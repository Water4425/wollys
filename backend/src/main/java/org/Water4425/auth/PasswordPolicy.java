package org.Water4425.auth;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Password rules. The frontend mirrors these in {@code frontend/src/auth/passwordPolicy.js}.
 *
 * <ul>
 *   <li>at least {@value #MIN_LENGTH} characters</li>
 *   <li>at most {@value #MAX_BYTES} bytes in UTF-8: bcrypt only uses the first 72 bytes,
 *       so anything longer would silently be ignored</li>
 *   <li>at least one capital letter, one digit and one special character</li>
 * </ul>
 */
public final class PasswordPolicy {
    public static final int MIN_LENGTH = 10;
    public static final int MAX_BYTES = 72;

    public static final String TOO_SHORT = "TOO_SHORT";
    public static final String TOO_LONG = "TOO_LONG";
    public static final String NO_UPPERCASE = "NO_UPPERCASE";
    public static final String NO_DIGIT = "NO_DIGIT";
    public static final String NO_SPECIAL = "NO_SPECIAL";

    private static final Pattern UPPER = Pattern.compile("\\p{Lu}");
    private static final Pattern DIGIT = Pattern.compile("\\p{Nd}");
    private static final Pattern SPECIAL = Pattern.compile("[^\\p{L}\\p{N}\\s]");

    private PasswordPolicy() {}

    /** Returns the list of broken rules; empty when the password is acceptable. */
    public static List<String> violations(String password) {
        List<String> out = new ArrayList<>();
        if (password == null) password = "";
        if (password.codePointCount(0, password.length()) < MIN_LENGTH) out.add(TOO_SHORT);
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) out.add(TOO_LONG);
        if (!UPPER.matcher(password).find()) out.add(NO_UPPERCASE);
        if (!DIGIT.matcher(password).find()) out.add(NO_DIGIT);
        if (!SPECIAL.matcher(password).find()) out.add(NO_SPECIAL);
        return out;
    }
}
