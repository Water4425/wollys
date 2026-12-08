package org.Water4425.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.util.Set;
import org.Water4425.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * <ul>
 *   <li>CSRF guard: every state-changing API request must carry the {@code X-Wolly} header.
 *       Browsers cannot add custom headers to cross-site requests without a CORS preflight,
 *       which this server never approves. (The session cookie is also SameSite=Strict.)</li>
 *   <li>Requires a logged-in session of an existing account for everything outside {@code /api/auth/}.</li>
 *   <li>Only the Administrator may use {@code /api/admin/}.</li>
 * </ul>
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {
    public static final String SESSION_USER_ID = "wolly.userId";
    /** Which password the session logged in with: a new password (set by an administrator) ends it. */
    public static final String SESSION_PASSWORD = "wolly.password";
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    private final UserRepository users;
    private final RememberMeService rememberMe;

    public AuthInterceptor(UserRepository users, RememberMeService rememberMe) {
        this.users = users;
        this.rememberMe = rememberMe;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!SAFE_METHODS.contains(request.getMethod()) && !"1".equals(request.getHeader("X-Wolly"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CSRF_HEADER_MISSING");
        }
        if (currentUserId(request) == null) {
            // no session (expired, or the server restarted): a remember-me cookie starts a new one
            Long remembered = rememberMe.resume(request);
            if (remembered != null) request.getSession(true).setAttribute(SESSION_USER_ID, remembered);
        }
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (path.startsWith("/api/auth/")) return true;
        Long userId = currentUserId(request);
        // the account may have been deleted by the Administrator since this session started
        User user = userId == null ? null : users.findById(userId).orElse(null);
        HttpSession current = request.getSession(false);
        String password = user == null ? null : passwordFingerprint(user);
        Object seen = current == null ? null : current.getAttribute(SESSION_PASSWORD);
        if (current != null && password != null && seen == null) current.setAttribute(SESSION_PASSWORD, password);
        if (user == null || (seen != null && !seen.equals(password))) {
            HttpSession session = request.getSession(false);
            if (session != null) session.invalidate();
            rememberMe.forget(request, response);
            throw new ApiException(HttpStatus.UNAUTHORIZED, "NOT_LOGGED_IN");
        }
        if (path.startsWith("/api/admin/") && !user.isAdmin()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ADMIN_ONLY");
        }
        return true;
    }

    /** A short fingerprint of the account's password hash (never the hash itself). */
    public static String passwordFingerprint(User user) {
        try {
            byte[] d = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(user.getPasswordHash().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            return java.util.HexFormat.of().formatHex(d, 0, 12);
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    public static Long currentUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        return session == null ? null : (Long) session.getAttribute(SESSION_USER_ID);
    }

    public static long requireUserId(HttpServletRequest request) {
        Long id = currentUserId(request);
        if (id == null) throw new ApiException(HttpStatus.UNAUTHORIZED, "NOT_LOGGED_IN");
        return id;
    }
}
