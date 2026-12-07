package org.Water4425.game;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;
import java.time.Instant;

/** One saved game per user, stored as the JSON document the frontend produces. */
@Entity
@Table(name = "game_saves")
public class GameSave {
    @Id
    private Long userId;

    @Lob
    @Column(nullable = false)
    private String data;

    @Column(nullable = false)
    private Instant updatedAt;

    protected GameSave() {}

    public GameSave(Long userId, String data) {
        this.userId = userId;
        update(data);
    }

    public void update(String data) {
        this.data = data;
        this.updatedAt = Instant.now();
    }

    public Long getUserId() { return userId; }
    public String getData() { return data; }
    public Instant getUpdatedAt() { return updatedAt; }
}
