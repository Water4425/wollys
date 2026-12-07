package org.Water4425.auth;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Any password is allowed, with two technical limits: it may not be empty, and it may be at most
 * {@value #MAX_BYTES} bytes in UTF-8, because bcrypt only uses the first 72 bytes (anything longer
 * would silently be ignored, so it is refused instead).
 * The frontend mirrors this in {@code frontend/src/auth/passwordPolicy.js}.
 */
public final class PasswordPolicy {
    public static final int MAX_BYTES = 72;

    public static final String EMPTY = "EMPTY";
    public static final String TOO_LONG = "TOO_LONG";

    private PasswordPolicy() {}

    /** Returns the list of broken rules; empty when the password is acceptable. */
    public static List<String> violations(String password) {
        List<String> out = new ArrayList<>();
        if (password == null || password.isEmpty()) out.add(EMPTY);
        else if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) out.add(TOO_LONG);
        return out;
    }
}
