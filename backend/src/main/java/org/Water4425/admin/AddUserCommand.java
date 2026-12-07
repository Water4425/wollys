package org.Water4425.admin;

import java.util.List;
import java.util.Locale;
import org.Water4425.auth.AuthService;
import org.Water4425.auth.PasswordPolicy;
import org.Water4425.auth.User;
import org.Water4425.common.ApiException;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Creates an account from the command line, without an invite, then exits:
 * <pre>
 *   ./run.sh --adduser --username=john --password='Cool-password-123' [--administrator=true]
 *   java -jar wolly-store.jar --adduser --username=... --password=... [--administrator=true]
 * </pre>
 * It works while the server is running (the database is opened in shared mode).
 */
@Component
@Order(0)
public class AddUserCommand implements ApplicationRunner {
    public static final String OPTION = "adduser";

    private final AuthService auth;
    private final ConfigurableApplicationContext context;

    public AddUserCommand(AuthService auth, ConfigurableApplicationContext context) {
        this.auth = auth;
        this.context = context;
    }

    /** Called from main(): no web server and no Spring banner when only adding a user. */
    public static boolean requested(String[] args) {
        for (String a : args) if (a.equals("--" + OPTION)) return true;
        return false;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!args.containsOption(OPTION)) return;
        int code = execute(args);
        System.exit(SpringApplication.exit(context, () -> code));
    }

    /** Returns the process exit code: 0 when the account was created. */
    public int execute(ApplicationArguments args) {
        String username = single(args, "username");
        String password = single(args, "password");
        String adminValue = single(args, "administrator");
        if (username == null || password == null) {
            System.err.println("Usage: --adduser --username=NAME --password=PASSWORD [--administrator=true|false]");
            return 2;
        }
        boolean admin;
        switch (adminValue == null ? "false" : adminValue.toLowerCase(Locale.ROOT)) {
            case "true", "yes", "1", "" -> admin = true;
            case "false", "no", "0" -> admin = false;
            default -> {
                System.err.println("--administrator must be true or false, not '" + adminValue + "'.");
                return 2;
            }
        }
        try {
            User user = auth.createUser(username, password, admin);
            System.out.println("Created " + (admin ? "administrator" : "user") + " '" + user.getUsername() + "'.");
            return 0;
        } catch (ApiException e) {
            System.err.println("Could not add the user: " + explain(e));
            return 1;
        }
    }

    private static String single(ApplicationArguments args, String name) {
        List<String> values = args.getOptionValues(name);
        return values == null || values.isEmpty() ? null : values.getLast();
    }

    private static String explain(ApiException e) {
        return switch (e.code()) {
            case "USERNAME_TAKEN" -> "that username is already taken.";
            case "INVALID_USERNAME" -> "the username must be 3-24 characters: letters, digits, . _ -";
            case "WEAK_PASSWORD" -> "the password needs " + String.join(", ", e.details().stream()
                    .map(AddUserCommand::rule).toList()) + ".";
            default -> e.code();
        };
    }

    private static String rule(String violation) {
        return switch (violation) {
            case PasswordPolicy.TOO_SHORT -> "at least " + PasswordPolicy.MIN_LENGTH + " characters";
            case PasswordPolicy.TOO_LONG -> "at most " + PasswordPolicy.MAX_BYTES + " bytes";
            case PasswordPolicy.NO_UPPERCASE -> "a capital letter";
            case PasswordPolicy.NO_DIGIT -> "a number";
            case PasswordPolicy.NO_SPECIAL -> "a special character (like ! ? # -)";
            default -> violation;
        };
    }
}
