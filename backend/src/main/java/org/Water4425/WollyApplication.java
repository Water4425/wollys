package org.Water4425;

import java.util.Map;
import org.Water4425.admin.AddUserCommand;
import org.springframework.boot.Banner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class WollyApplication {
    public static void main(String[] args) {
        SpringApplication app = new SpringApplication(WollyApplication.class);
        if (AddUserCommand.requested(args)) {
            // a one-off command: no web server, no banner, only warnings in the log
            app.setWebApplicationType(WebApplicationType.NONE);
            app.setBannerMode(Banner.Mode.OFF);
            app.setDefaultProperties(Map.of("logging.level.root", "WARN"));
        }
        app.run(args);
    }
}
