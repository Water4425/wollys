package nl.wolly.auth;

public final class AuthDtos {
    private AuthDtos() {}

    public record RegisterRequest(String username, String password) {}

    public record LoginRequest(String username, String password, String totpCode) {}

    public record UserView(long id, String username, boolean totpEnabled) {
        static UserView of(User u) {
            return new UserView(u.getId(), u.getUsername(), u.isTotpEnabled());
        }
    }

    public record PolicyView(int minLength, int maxBytes, boolean requireUppercase,
                             boolean requireDigit, boolean requireSpecial, boolean totpAvailable) {}

    public record TotpSetupView(String secret, String otpauthUri) {}

    public record TotpCodeRequest(String code) {}

    public record TotpDisableRequest(String password, String code) {}
}
