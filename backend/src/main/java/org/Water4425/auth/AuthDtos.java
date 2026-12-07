package org.Water4425.auth;

public final class AuthDtos {
    private AuthDtos() {}

    public record RegisterRequest(String username, String password, String invite) {}

    public record LoginRequest(String username, String password, Boolean rememberMe) {}

    public record UserView(long id, String username, boolean admin) {
        static UserView of(User u) {
            return new UserView(u.getId(), u.getUsername(), u.isAdmin());
        }
    }

    public record InviteCheck(boolean valid, java.time.Instant expiresAt) {}

    public record PolicyView(int minLength, int maxBytes, boolean requireUppercase,
                             boolean requireDigit, boolean requireSpecial) {}

}
