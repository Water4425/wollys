package org.Water4425.auth;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Small in-memory brute force guard: after {@value #MAX_FAILURES} failed logins for the
 * same username from the same address, further attempts are refused for a while.
 */
@Component
public class LoginRateLimiter {
    static final int MAX_FAILURES = 5;
    static final Duration LOCK = Duration.ofMinutes(2);

    private record Entry(int failures, Instant lockedUntil) {}

    private final ConcurrentHashMap<String, Entry> entries = new ConcurrentHashMap<>();

    public boolean isLocked(String key) {
        Entry e = entries.get(key);
        return e != null && e.lockedUntil() != null && Instant.now().isBefore(e.lockedUntil());
    }

    public void recordFailure(String key) {
        entries.compute(key, (k, e) -> {
            int failures = (e == null || (e.lockedUntil() != null && Instant.now().isAfter(e.lockedUntil())))
                    ? 1 : e.failures() + 1;
            Instant until = failures >= MAX_FAILURES ? Instant.now().plus(LOCK) : null;
            return new Entry(failures, until);
        });
        if (entries.size() > 50_000) entries.clear();
    }

    public void recordSuccess(String key) {
        entries.remove(key);
    }
}
