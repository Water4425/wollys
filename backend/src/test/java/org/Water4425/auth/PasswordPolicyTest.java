package org.Water4425.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PasswordPolicyTest {
    @Test
    void acceptsStrongPassword() {
        assertThat(PasswordPolicy.violations("Wolly-Bear-2026")).isEmpty();
    }

    @Test
    void reportsEachMissingRule() {
        assertThat(PasswordPolicy.violations("short")).contains(
                PasswordPolicy.TOO_SHORT, PasswordPolicy.NO_UPPERCASE, PasswordPolicy.NO_DIGIT, PasswordPolicy.NO_SPECIAL);
        assertThat(PasswordPolicy.violations("alllowercase1!")).containsExactly(PasswordPolicy.NO_UPPERCASE);
        assertThat(PasswordPolicy.violations("NoDigitsHere!")).containsExactly(PasswordPolicy.NO_DIGIT);
        assertThat(PasswordPolicy.violations("NoSpecial123")).containsExactly(PasswordPolicy.NO_SPECIAL);
    }

    @Test
    void enforcesBcryptByteLimit() {
        String seventyTwo = "A1!" + "a".repeat(69);
        assertThat(PasswordPolicy.violations(seventyTwo)).isEmpty();
        assertThat(PasswordPolicy.violations(seventyTwo + "a")).containsExactly(PasswordPolicy.TOO_LONG);
        // multi-byte characters count by bytes: 30 x "é" (2 bytes) + 13 = 73 bytes
        assertThat(PasswordPolicy.violations("A1!" + "é".repeat(30) + "aaaaaaaaaa")).contains(PasswordPolicy.TOO_LONG);
    }
}
