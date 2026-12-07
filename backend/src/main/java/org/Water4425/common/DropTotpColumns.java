package org.Water4425.common;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Two-factor login (TOTP) was removed. Databases from older versions still have its columns, and
 * totp_enabled is NOT NULL without a default, so new accounts could not be saved: drop them.
 */
@Component
@Order(-10)
public class DropTotpColumns implements ApplicationRunner {
    private final JdbcTemplate jdbc;

    public DropTotpColumns(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        for (String column : new String[] {"totp_secret", "totp_enabled", "totp_last_step"}) {
            jdbc.execute("alter table users drop column if exists " + column);
        }
    }
}
