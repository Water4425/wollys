package org.Water4425.admin;

import org.Water4425.auth.AuthService;
import org.Water4425.auth.WollyProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Creates the Administrator account on startup if it does not exist yet. */
@Component
public class AdminBootstrap implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final AuthService auth;
    private final WollyProperties props;

    public AdminBootstrap(AuthService auth, WollyProperties props) {
        this.auth = auth;
        this.props = props;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (args.containsOption(AddUserCommand.OPTION)) return; // a one-off command, not the server
        String generated = auth.ensureAdmin(props.adminPassword());
        if (generated != null) {
            log.warn("""

                    ============================================================
                    Created the Administrator account. Log in with:
                      username: Administrator
                      password: {}
                    This password is shown only once. To choose your own, set
                    WOLLY_ADMIN_PASSWORD and restart.
                    ============================================================""", generated);
        }
    }
}
