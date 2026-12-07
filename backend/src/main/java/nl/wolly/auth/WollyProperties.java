package nl.wolly.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param totpEnabled feature flag for two-factor authentication. TOTP is implemented
 *                    but not finished as a product feature, so it stays off for now.
 * @param totpIssuer  issuer name shown in authenticator apps
 */
@ConfigurationProperties(prefix = "wolly")
public record WollyProperties(boolean totpEnabled, String totpIssuer) {
    public WollyProperties {
        if (totpIssuer == null || totpIssuer.isBlank()) totpIssuer = "Wolly Store";
    }
}
