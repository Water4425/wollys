package org.Water4425.auth;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param adminPassword optional: creates an "Administrator" account with this password (env WOLLY_ADMIN_PASSWORD).
 *                      When set, it is applied at every start, so it also resets a forgotten password.
 */
@ConfigurationProperties(prefix = "wolly")
public record WollyProperties(String adminPassword) {
    public WollyProperties {
        if (adminPassword != null && adminPassword.isBlank()) adminPassword = null;
    }
}
