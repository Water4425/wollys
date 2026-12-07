package org.Water4425.auth;

import java.net.URLEncoder;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.OptionalLong;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Service;

/**
 * Time-based one-time passwords (RFC 6238, HMAC-SHA1, 6 digits, 30 second steps),
 * compatible with common authenticator apps.
 *
 * <p>Implemented and tested, but switched off by {@code wolly.totp-enabled=false}
 * until the feature is finished.
 */
@Service
public class TotpService {
    public static final int DIGITS = 6;
    public static final long STEP_SECONDS = 30;
    /** Accept codes from one step before or after the current one, for clock drift. */
    public static final int WINDOW = 1;

    private static final int[] POW10 = {1, 10, 100, 1_000, 10_000, 100_000, 1_000_000, 10_000_000, 100_000_000};

    private final SecureRandom random = new SecureRandom();
    private final Clock clock;

    public TotpService() {
        this(Clock.systemUTC());
    }

    TotpService(Clock clock) {
        this.clock = clock;
    }

    /** A new random 160-bit secret, Base32 encoded. */
    public String generateSecret() {
        byte[] bytes = new byte[20];
        random.nextBytes(bytes);
        return Base32.encode(bytes);
    }

    /** The otpauth:// URI that authenticator apps read from a QR code. */
    public String provisioningUri(String issuer, String account, String secret) {
        String label = enc(issuer) + ":" + enc(account);
        return "otpauth://totp/" + label + "?secret=" + secret + "&issuer=" + enc(issuer)
                + "&algorithm=SHA1&digits=" + DIGITS + "&period=" + STEP_SECONDS;
    }

    public long currentStep() {
        return Math.floorDiv(clock.millis() / 1000, STEP_SECONDS);
    }

    /** The code for a given time step. */
    public String codeAt(String base32Secret, long step) {
        return generate(Base32.decode(base32Secret), step, "HmacSHA1", DIGITS);
    }

    /**
     * Checks a code against the current time window.
     *
     * @param lastUsedStep the last step that was accepted for this user (or null);
     *                     codes at or before it are rejected so a code works only once
     * @return the matched step, to be stored as the new last used step
     */
    public OptionalLong verify(String base32Secret, String code, Long lastUsedStep) {
        if (base32Secret == null || code == null) return OptionalLong.empty();
        String trimmed = code.replace(" ", "");
        if (!trimmed.matches("\\d{" + DIGITS + "}")) return OptionalLong.empty();
        byte[] key = Base32.decode(base32Secret);
        long now = currentStep();
        for (long step = now - WINDOW; step <= now + WINDOW; step++) {
            if (lastUsedStep != null && step <= lastUsedStep) continue;
            String expected = generate(key, step, "HmacSHA1", DIGITS);
            if (MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII),
                    trimmed.getBytes(StandardCharsets.US_ASCII))) {
                return OptionalLong.of(step);
            }
        }
        return OptionalLong.empty();
    }

    /** RFC 4226 HOTP with a configurable HMAC algorithm (RFC 6238 test vectors use SHA1/256/512). */
    static String generate(byte[] key, long counter, String algorithm, int digits) {
        try {
            Mac mac = Mac.getInstance(algorithm);
            mac.init(new SecretKeySpec(key, algorithm));
            byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(counter).array());
            int offset = hash[hash.length - 1] & 0x0f;
            int binary = ((hash[offset] & 0x7f) << 24)
                    | ((hash[offset + 1] & 0xff) << 16)
                    | ((hash[offset + 2] & 0xff) << 8)
                    | (hash[offset + 3] & 0xff);
            int otp = binary % POW10[digits];
            return String.format("%0" + digits + "d", otp);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8).replace("+", "%20");
    }
}
