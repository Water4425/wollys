package org.Water4425.auth;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class PasswordPolicyTest {
    @Test
    void anyPasswordIsAllowed() {
        assertThat(PasswordPolicy.violations("a")).isEmpty();
        assertThat(PasswordPolicy.violations("coolpassword123")).isEmpty();
        assertThat(PasswordPolicy.violations("wachtwoord met spaties")).isEmpty();
    }

    @Test
    void onlyEmptyAndOverTheBcryptLimitAreRefused() {
        assertThat(PasswordPolicy.violations("")).containsExactly(PasswordPolicy.EMPTY);
        assertThat(PasswordPolicy.violations(null)).containsExactly(PasswordPolicy.EMPTY);
        String seventyTwo = "a".repeat(72);
        assertThat(PasswordPolicy.violations(seventyTwo)).isEmpty();
        assertThat(PasswordPolicy.violations(seventyTwo + "a")).containsExactly(PasswordPolicy.TOO_LONG);
        assertThat(PasswordPolicy.violations("é".repeat(37))).containsExactly(PasswordPolicy.TOO_LONG); // 74 bytes
    }
}
