package org.Water4425.auth;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.Water4425.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private static final org.slf4j.Logger LOG = org.slf4j.LoggerFactory.getLogger(AuthService.class);
    private static final Pattern USERNAME = Pattern.compile("[A-Za-z0-9_.-]{3,24}");

    private final UserRepository users;
    private final LoginRateLimiter limiter;
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(12);
    /** Compared against when the user does not exist, so both paths take the same time. */
    private final String dummyHash;

    private final org.Water4425.admin.InviteService invites;

    public AuthService(UserRepository users, LoginRateLimiter limiter, org.Water4425.admin.InviteService invites) {
        this.invites = invites;
        this.users = users;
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

    /** An administrator renames an account (any account; no name is special). */
    @Transactional
    public User rename(long id, String username) {
        User user = existing(id);
        checkUsername(username);
        String key = username.toLowerCase(Locale.ROOT);
        if (!key.equals(user.getUsernameKey()) && users.existsByUsernameKey(key)) {
            throw new ApiException(HttpStatus.CONFLICT, "USERNAME_TAKEN");
        }
        user.setUsername(username);
        return user;
    }

    /** An administrator sets a new password for an account. */
    @Transactional
    public User setPassword(long id, String password) {
        User user = existing(id);
        checkPassword(password);
        user.setPasswordHash(encoder.encode(password));
        return user;
    }

    private User existing(long id) {
        return users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND"));
    }

    private static void checkUsername(String username) {
        if (username == null || !USERNAME.matcher(username).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_USERNAME");
        }
    }

    private static void checkPassword(String password) {
        List<String> problems = PasswordPolicy.violations(password);
        if (!problems.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", problems);
        }
    }

    private static void checkNewAccount(String username, String password) {
        checkUsername(username);
        List<String> problems = PasswordPolicy.violations(password);
        if (!problems.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", problems);
        }
    }

    /**
     * There is no administrator by default: make one with `run.sh --adduser ... --administrator=true`.
     * Optionally, WOLLY_ADMIN_PASSWORD creates an administrator named "Administrator" with that password
     * (or resets its password at every start). The name gives no rights by itself: a normal player who
     * is called "Administrator" is left alone.
     */
    @Transactional
    public void setUpAdministrator(String configuredPassword) {
        if (configuredPassword == null) return;
        User existing = users.findByUsernameKey(User.ADMIN_KEY).orElse(null);
        if (existing != null && !existing.isAdmin()) {
            LOG.warn("WOLLY_ADMIN_PASSWORD is ignored: the name \"{}\" belongs to a normal player. Rename them, "
                    + "or make an administrator with run.sh --adduser.", existing.getUsername());
            return;
        }
        List<String> problems = PasswordPolicy.violations(configuredPassword);
        if (!problems.isEmpty()) {
            throw new IllegalStateException("WOLLY_ADMIN_PASSWORD is not usable (empty or over 72 bytes): " + problems);
        }
        if (existing == null) {
            users.save(new User(User.ADMIN_NAME, encoder.encode(configuredPassword), true));
        } else if (!encoder.matches(configuredPassword, existing.getPasswordHash())) {
            existing.setPasswordHash(encoder.encode(configuredPassword));
        }
    }

    public boolean hasAdministrator() {
        return users.existsByAdminTrue();
    }

    @Transactional
    public User login(String username, String password, String clientAddress) {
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
        limiter.recordSuccess(key);
        return user;
    }

    public User get(long id) {
        return users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "NOT_LOGGED_IN"));
    }
}
