package nl.wolly.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import java.util.Set;
import nl.wolly.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * <ul>
 *   <li>CSRF guard: every state-changing API request must carry the {@code X-Wolly} header.
 *       Browsers cannot add custom headers to cross-site requests without a CORS preflight,
 *       which this server never approves. (The session cookie is also SameSite=Strict.)</li>
 *   <li>Requires a logged-in session for everything outside {@code /api/auth/}.</li>
 * </ul>
 */
@Component
public class AuthInterceptor implements HandlerInterceptor {
    public static final String SESSION_USER_ID = "wolly.userId";
    private static final Set<String> SAFE_METHODS = Set.of("GET", "HEAD", "OPTIONS");

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!SAFE_METHODS.contains(request.getMethod()) && !"1".equals(request.getHeader("X-Wolly"))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "CSRF_HEADER_MISSING");
        }
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (path.startsWith("/api/auth/")) return true;
        if (currentUserId(request) == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "NOT_LOGGED_IN");
        }
        return true;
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
