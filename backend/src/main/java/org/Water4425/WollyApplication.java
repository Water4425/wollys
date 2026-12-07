package org.Water4425;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class WollyApplication {
    public static void main(String[] args) {
        SpringApplication.run(WollyApplication.class, args);
    }
}
