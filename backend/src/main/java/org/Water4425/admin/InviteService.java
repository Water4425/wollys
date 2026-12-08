package org.Water4425.admin;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import org.Water4425.auth.AuthDtos.InviteCheck;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class InviteService {
    public static final Duration LIFETIME = Duration.ofHours(1);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final InviteRepository invites;

    public InviteService(InviteRepository invites) {
        this.invites = invites;
    }

    public record Created(long id, String token, Instant expiresAt) {}

    /** A new invite; the plain token is returned only now and is not stored. */
    @Transactional
    public Created create() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Instant now = Instant.now();
        Invite invite = invites.save(new Invite(hash(token), now, now.plus(LIFETIME)));
        return new Created(invite.getId(), token, invite.getExpiresAt());
    }

    public InviteCheck check(String token) {
        return invites.findByTokenHash(hash(token))
                .filter(i -> i.getUsedAt() == null && i.getExpiresAt().isAfter(Instant.now()))
                .map(i -> new InviteCheck(true, i.getExpiresAt()))
                .orElse(new InviteCheck(false, null));
    }

    /** Uses up the invite for `username`. Must run inside the transaction that creates the account. */
    @Transactional
    public boolean claim(String token, String username) {
        return invites.claim(hash(token), Instant.now(), username) == 1;
    }

    public List<Invite> recent() {
        return invites.findTop50ByOrderByCreatedAtDesc();
    }

    /** Clears the invite history: used and expired invites. Links that still work are kept. */
    @Transactional
    public int clearHistory() {
        return invites.deleteFinished(Instant.now());
    }

    @Transactional
    public void revoke(long id) {
        invites.deleteById(id);
    }

    public static String hash(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
