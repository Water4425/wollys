package org.Water4425.game;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

/**
 * When an administrator last reset a player's progress. A page that loaded its game before that
 * moment may no longer save (it would put the old progress back).
 */
@Entity
@Table(name = "progress_resets")
public class ProgressReset {
    @Id
    private Long userId;

    @Column(nullable = false)
    private Instant resetAt;

    protected ProgressReset() {}

    public ProgressReset(Long userId, Instant resetAt) {
        this.userId = userId;
        this.resetAt = resetAt;
    }

    public Long getUserId() { return userId; }
    public Instant getResetAt() { return resetAt; }
}
