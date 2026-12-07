package org.Water4425.admin;

import org.Water4425.auth.AuthService;
import org.Water4425.auth.WollyProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** On startup: applies WOLLY_ADMIN_PASSWORD if set, and says how to create an administrator if there is none. */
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
        auth.setUpAdministrator(props.adminPassword());
        if (!auth.hasAdministrator()) {
            log.warn("""

                    ============================================================
                    There is no administrator yet, so nobody can invite players.
                    Create one (this also works while the server runs):
                      ./run.sh --adduser --username=NAME --password=PASSWORD --administrator=true
                    ============================================================""");
        }
    }
}
