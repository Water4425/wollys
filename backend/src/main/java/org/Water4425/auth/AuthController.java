package org.Water4425.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.util.Map;
import org.Water4425.auth.AuthDtos.LoginRequest;
import org.Water4425.auth.AuthDtos.PolicyView;
import org.Water4425.auth.AuthDtos.RegisterRequest;
import org.Water4425.auth.AuthDtos.TotpCodeRequest;
import org.Water4425.auth.AuthDtos.TotpDisableRequest;
import org.Water4425.auth.AuthDtos.TotpSetupView;
import org.Water4425.auth.AuthDtos.UserView;
import org.Water4425.admin.InviteService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;
    private final WollyProperties props;
    private final InviteService invites;
    private final RememberMeService rememberMe;

    public AuthController(AuthService auth, WollyProperties props, InviteService invites, RememberMeService rememberMe) {
        this.auth = auth;
        this.props = props;
        this.invites = invites;
        this.rememberMe = rememberMe;
    }

    @GetMapping("/policy")
    public PolicyView policy() {
        return new PolicyView(PasswordPolicy.MIN_LENGTH, PasswordPolicy.MAX_BYTES, true, true, true, props.totpEnabled());
    }

    @PostMapping("/register")
    public UserView register(@RequestBody RegisterRequest req, HttpServletRequest http) {
        User user = auth.register(req.username(), req.password(), req.invite());
        startSession(http, user);
        return UserView.of(user);
    }

    @PostMapping("/login")
    public UserView login(@RequestBody LoginRequest req, HttpServletRequest http, HttpServletResponse response) {
        User user = auth.login(req.username(), req.password(), req.totpCode(), http.getRemoteAddr());
        startSession(http, user);
        if (Boolean.TRUE.equals(req.rememberMe())) rememberMe.remember(user.getId(), response);
        return UserView.of(user);
    }

    @PostMapping("/logout")
    public Map<String, Boolean> logout(HttpServletRequest http, HttpServletResponse response) {
        HttpSession session = http.getSession(false);
        if (session != null) session.invalidate();
        rememberMe.forget(http, response);
        return Map.of("ok", true);
    }

    /** Lets the login page know whether an invite link can still be used. */
    @GetMapping("/invite/{token}")
    public AuthDtos.InviteCheck invite(@PathVariable String token) {
        return invites.check(token);
    }

    @GetMapping("/me")
    public UserView me(HttpServletRequest http) {
        return UserView.of(auth.get(AuthInterceptor.requireUserId(http)));
    }

    @PostMapping("/totp/setup")
    public TotpSetupView totpSetup(HttpServletRequest http) {
        return auth.startTotpSetup(AuthInterceptor.requireUserId(http));
    }

    @PostMapping("/totp/enable")
    public UserView totpEnable(@RequestBody TotpCodeRequest req, HttpServletRequest http) {
        return UserView.of(auth.confirmTotp(AuthInterceptor.requireUserId(http), req.code()));
    }

    @PostMapping("/totp/disable")
    public UserView totpDisable(@RequestBody TotpDisableRequest req, HttpServletRequest http) {
        return UserView.of(auth.disableTotp(AuthInterceptor.requireUserId(http), req.password(), req.code()));
    }

    private static void startSession(HttpServletRequest http, User user) {
        HttpSession existing = http.getSession(false);
        if (existing != null) existing.invalidate(); // new id after login: no session fixation
        http.getSession(true).setAttribute(AuthInterceptor.SESSION_USER_ID, user.getId());
    }
}
