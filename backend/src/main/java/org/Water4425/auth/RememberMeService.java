package org.Water4425.auth;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import org.Water4425.admin.InviteService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Service;

/**
 * "Remember me": a random 256-bit token in a long-lived, HttpOnly, SameSite=Strict cookie. When a
 * request has no session but a valid token, a new session is started for that user. Unlike the
 * session itself, this survives server restarts. Logging out deletes the token.
 */
@Service
public class RememberMeService {
    public static final String COOKIE = "WOLLYREMEMBER";
    public static final Duration LIFETIME = Duration.ofDays(30);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final RememberTokenRepository tokens;
    private final UserRepository users;
    private final boolean secureCookie;

    public RememberMeService(RememberTokenRepository tokens, UserRepository users,
                             @Value("${server.servlet.session.cookie.secure:false}") boolean secureCookie) {
        this.tokens = tokens;
        this.users = users;
        this.secureCookie = secureCookie;
    }

    public void remember(long userId, HttpServletResponse response) {
        tokens.deleteExpired(Instant.now());
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        tokens.save(new RememberToken(InviteService.hash(token), userId, Instant.now().plus(LIFETIME)));
        setCookie(response, token, LIFETIME);
    }

    /** The user id a valid remember-me cookie stands for, or null. */
    public Long resume(HttpServletRequest request) {
        String token = cookie(request);
        if (token == null) return null;
        return tokens.findByTokenHash(InviteService.hash(token))
                .filter(t -> t.getExpiresAt().isAfter(Instant.now()))
                .map(RememberToken::getUserId)
                .filter(users::existsById)
                .orElse(null);
    }

    public void forget(HttpServletRequest request, HttpServletResponse response) {
        String token = cookie(request);
        if (token != null) tokens.deleteByHash(InviteService.hash(token));
        setCookie(response, "", Duration.ZERO);
    }

    public void forgetUser(long userId) {
        tokens.deleteByUserId(userId);
    }

    private static String cookie(HttpServletRequest request) {
        if (request.getCookies() == null) return null;
        for (Cookie c : request.getCookies()) {
            if (COOKIE.equals(c.getName()) && !c.getValue().isBlank()) return c.getValue();
        }
        return null;
    }

    private void setCookie(HttpServletResponse response, String value, Duration maxAge) {
        ResponseCookie cookie = ResponseCookie.from(COOKIE, value)
                .httpOnly(true).secure(secureCookie).sameSite("Strict").path("/api").maxAge(maxAge).build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }
}
