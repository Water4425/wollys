package org.Water4425.auth;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class TotpServiceTest {
    private static final byte[] RFC_KEY = "12345678901234567890".getBytes(StandardCharsets.US_ASCII);

    /** Test vectors from RFC 6238 appendix B (SHA1, 8 digits). */
    @Test
    void matchesRfc6238Vectors() {
        long[][] vectors = {{59L, 94287082L}, {1111111109L, 7081804L}, {1111111111L, 14050471L},
                {1234567890L, 89005924L}, {2000000000L, 69279037L}, {20000000000L, 65353130L}};
        for (long[] v : vectors) {
            String code = TotpService.generate(RFC_KEY, v[0] / 30, "HmacSHA1", 8);
            assertThat(code).isEqualTo(String.format("%08d", v[1]));
        }
    }

    @Test
    void base32RoundTrip() {
        String encoded = Base32.encode(RFC_KEY);
        assertThat(encoded).isEqualTo("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
        assertThat(Base32.decode(encoded)).isEqualTo(RFC_KEY);
    }

    @Test
    void verifiesWithinWindowAndRejectsReplay() {
        Clock clock = Clock.fixed(Instant.ofEpochSecond(1_700_000_000L), ZoneOffset.UTC);
        TotpService totp = new TotpService(clock);
        String secret = totp.generateSecret();
        long now = totp.currentStep();

        assertThat(totp.verify(secret, totp.codeAt(secret, now), null)).hasValue(now);
        assertThat(totp.verify(secret, totp.codeAt(secret, now - 1), null)).hasValue(now - 1);
        assertThat(totp.verify(secret, totp.codeAt(secret, now + 3), null)).isEmpty();
        // same code again after it was used
        assertThat(totp.verify(secret, totp.codeAt(secret, now), now)).isEmpty();
        assertThat(totp.verify(secret, "abc", null)).isEmpty();
    }

    @Test
    void buildsProvisioningUri() {
        String uri = new TotpService().provisioningUri("Wolly Store", "anna", "ABC");
        assertThat(uri).startsWith("otpauth://totp/Wolly%20Store:anna?secret=ABC&issuer=Wolly%20Store");
    }
}
