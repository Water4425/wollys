package org.Water4425.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param totpEnabled feature flag for two-factor authentication. TOTP is implemented
 *                    but not finished as a product feature, so it stays off for now.
 * @param totpIssuer  issuer name shown in authenticator apps
 * @param adminPassword optional: creates an "Administrator" account with this password (env WOLLY_ADMIN_PASSWORD).
 *                    When set, it is applied at every start, so it also resets a forgotten password.
 *                    When not set, a random password is generated the first time and logged once.
 */
@ConfigurationProperties(prefix = "wolly")
public record WollyProperties(boolean totpEnabled, String totpIssuer, String adminPassword) {
    public WollyProperties {
        if (totpIssuer == null || totpIssuer.isBlank()) totpIssuer = "Wolly Store";
        if (adminPassword != null && adminPassword.isBlank()) adminPassword = null;
    }
}
