package org.Water4425.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "users")
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Lower-cased username, used for uniqueness and lookup. */
    @Column(nullable = false, unique = true, length = 24)
    private String usernameKey;

    /** Username as the user typed it. */
    @Column(nullable = false, length = 24)
    private String username;

    @Column(nullable = false, length = 60)
    private String passwordHash;

    @Column(nullable = false)
    private Instant createdAt;

    /** Administrators manage invites and users (made with `run.sh --adduser ... --administrator=true`). */
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean admin;

    /** The name of the optional administrator made from WOLLY_ADMIN_PASSWORD; it gives no rights by itself. */
    public static final String ADMIN_KEY = "administrator";
    public static final String ADMIN_NAME = "Administrator";

    protected User() {}

    public User(String username, String passwordHash) {
        this.username = username;
        this.usernameKey = username.toLowerCase(java.util.Locale.ROOT);
        this.passwordHash = passwordHash;
        this.createdAt = Instant.now();
    }

    public User(String username, String passwordHash, boolean admin) {
        this(username, passwordHash);
        this.admin = admin;
    }

    public Long getId() { return id; }
    public String getUsername() { return username; }
    public String getUsernameKey() { return usernameKey; }
    public void setUsername(String username) {
        this.username = username;
        this.usernameKey = username.toLowerCase(java.util.Locale.ROOT);
    }
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public Instant getCreatedAt() { return createdAt; }
    public boolean isAdmin() { return admin; }
    public void setAdmin(boolean admin) { this.admin = admin; }
}
