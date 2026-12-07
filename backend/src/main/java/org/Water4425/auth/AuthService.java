package org.Water4425.auth;

import java.util.List;
import java.util.Locale;
import java.util.OptionalLong;
import java.util.regex.Pattern;
import org.Water4425.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9_.-]{3,24}");

    private final UserRepository users;
    private final TotpService totp;
    private final WollyProperties props;
    private final LoginRateLimiter limiter;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);
    /** Compared against when the user does not exist, so both paths take the same time. */
    private final String dummyHash;

    private final org.Water4425.admin.InviteService invites;

    public AuthService(UserRepository users, TotpService totp, WollyProperties props, LoginRateLimiter limiter,
                       org.Water4425.admin.InviteService invites) {
        this.invites = invites;
        this.users = users;
        this.totp = totp;
        this.props = props;
        this.limiter = limiter;
        this.dummyHash = encoder.encode("Dummy-password-1");
    }

    /**
     * Registration only works with an invite link from the Administrator. The invite is claimed in the
     * same transaction that creates the account: if anything fails, the invite stays unused, and two
     * registrations can never share one invite.
     */
    @Transactional
    public User register(String username, String password, String inviteToken) {
        if (inviteToken == null || inviteToken.isBlank()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "INVITE_INVALID");
        }
        checkNewAccount(username, password);
        if (!invites.claim(inviteToken, username)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "INVITE_INVALID");
        }
        if (users.existsByUsernameKey(username.toLowerCase(Locale.ROOT))) {
            throw new ApiException(HttpStatus.CONFLICT, "USERNAME_TAKEN"); // rolls back the claim
        }
        return users.save(new User(username, encoder.encode(password)));
    }

    /** Creates an account directly, without an invite (used by the `--adduser` command line). */
    @Transactional
    public User createUser(String username, String password, boolean admin) {
        checkNewAccount(username, password);
        if (users.existsByUsernameKey(username.toLowerCase(Locale.ROOT))) {
            throw new ApiException(HttpStatus.CONFLICT, "USERNAME_TAKEN");
        }
        return users.save(new User(username, encoder.encode(password), admin));
    }

    private static void checkNewAccount(String username, String password) {
        if (username == null || !USERNAME.matcher(username).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_USERNAME");
        }
        List<String> problems = PasswordPolicy.violations(password);
        if (!problems.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", problems);
        }
    }

    /**
     * Makes sure the Administrator account exists. With a configured password it is (re)applied, so
     * setting WOLLY_ADMIN_PASSWORD and restarting resets a forgotten password.
     * Returns the generated password when one had to be made up, otherwise null.
     */
    @Transactional
    public String ensureAdmin(String configuredPassword) {
        if (configuredPassword != null) {
            List<String> problems = PasswordPolicy.violations(configuredPassword);
            if (!problems.isEmpty()) {
                throw new IllegalStateException("WOLLY_ADMIN_PASSWORD does not meet the password rules: " + problems);
            }
        }
        User admin = users.findByUsernameKey(User.ADMIN_KEY).orElse(null);
        if (admin != null) {
            if (configuredPassword != null && !encoder.matches(configuredPassword, admin.getPasswordHash())) {
                admin.setPasswordHash(encoder.encode(configuredPassword));
            }
            return null;
        }
        String password = configuredPassword != null ? configuredPassword : randomPassword();
        users.save(new User(User.ADMIN_NAME, encoder.encode(password)));
        return configuredPassword != null ? null : password;
    }

    private static String randomPassword() {
        byte[] bytes = new byte[18];
        new java.security.SecureRandom().nextBytes(bytes);
        // 24 random base64url characters plus one of each required kind
        return java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(bytes) + "Aa1!";
    }

    @Transactional
    public User login(String username, String password, String totpCode, String clientAddress) {
        if (username == null || password == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "BAD_REQUEST");
        }
        String key = username.toLowerCase(Locale.ROOT) + "|" + clientAddress;
        if (limiter.isLocked(key)) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_ATTEMPTS");
        }
        // bcrypt ignores bytes past 72; refuse such passwords instead of half-checking them.
        boolean tooLong = password.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > PasswordPolicy.MAX_BYTES;
        User user = users.findByUsernameKey(username.toLowerCase(Locale.ROOT)).orElse(null);
        boolean ok = !tooLong && encoder.matches(password, user != null ? user.getPasswordHash() : dummyHash) && user != null;
        if (!ok) {
            limiter.recordFailure(key);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        }
        if (props.totpEnabled() && user.isTotpEnabled()) {
            if (totpCode == null || totpCode.isBlank()) {
                throw new ApiException(HttpStatus.UNAUTHORIZED, "TOTP_REQUIRED");
            }
            OptionalLong step = totp.verify(user.getTotpSecret(), totpCode, user.getTotpLastStep());
            if (step.isEmpty()) {
                limiter.recordFailure(key);
                throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_TOTP");
            }
            user.setTotpLastStep(step.getAsLong());
        }
        limiter.recordSuccess(key);
        return user;
    }

    public User get(long id) {
        return users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "NOT_LOGGED_IN"));
    }

    // ---- TOTP (behind the wolly.totp-enabled feature flag) ----

    private void requireTotpFeature() {
        if (!props.totpEnabled()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FEATURE_DISABLED");
        }
    }

    @Transactional
    public AuthDtos.TotpSetupView startTotpSetup(long userId) {
        requireTotpFeature();
        User user = get(userId);
        if (user.isTotpEnabled()) throw new ApiException(HttpStatus.CONFLICT, "TOTP_ALREADY_ENABLED");
        String secret = totp.generateSecret();
        user.setTotpSecret(secret);
        user.setTotpLastStep(null);
        return new AuthDtos.TotpSetupView(secret, totp.provisioningUri(props.totpIssuer(), user.getUsername(), secret));
    }

    @Transactional
    public User confirmTotp(long userId, String code) {
        requireTotpFeature();
        User user = get(userId);
        if (user.isTotpEnabled()) throw new ApiException(HttpStatus.CONFLICT, "TOTP_ALREADY_ENABLED");
        if (user.getTotpSecret() == null) throw new ApiException(HttpStatus.BAD_REQUEST, "TOTP_NOT_SET_UP");
        OptionalLong step = totp.verify(user.getTotpSecret(), code, null);
        if (step.isEmpty()) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_TOTP");
        user.setTotpEnabled(true);
        user.setTotpLastStep(step.getAsLong());
        return user;
    }

    @Transactional
    public User disableTotp(long userId, String password, String code) {
        requireTotpFeature();
        User user = get(userId);
        if (!user.isTotpEnabled()) throw new ApiException(HttpStatus.BAD_REQUEST, "TOTP_NOT_ENABLED");
        if (password == null || !encoder.matches(password, user.getPasswordHash())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_CREDENTIALS");
        }
        if (totp.verify(user.getTotpSecret(), code, user.getTotpLastStep()).isEmpty()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_TOTP");
        }
        user.setTotpEnabled(false);
        user.setTotpSecret(null);
        user.setTotpLastStep(null);
        return user;
    }
}
