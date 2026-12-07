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

    /** Base32 TOTP secret; set during setup, only used once totpEnabled is true. */
    @Column(length = 64)
    private String totpSecret;

    @Column(nullable = false)
    private boolean totpEnabled;

    /** Last accepted TOTP time step, to reject replays of the same code. */
    private Long totpLastStep;

    @Column(nullable = false)
    private Instant createdAt;

    /** Extra administrators (made with `run.sh --adduser ... --administrator=true`). */
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean admin;

    /** Lower-cased username of the built-in account that manages invites and users. */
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
    public String getPasswordHash() { return passwordHash; }
    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public String getTotpSecret() { return totpSecret; }
    public void setTotpSecret(String totpSecret) { this.totpSecret = totpSecret; }
    public boolean isTotpEnabled() { return totpEnabled; }
    public void setTotpEnabled(boolean totpEnabled) { this.totpEnabled = totpEnabled; }
    public Long getTotpLastStep() { return totpLastStep; }
    public void setTotpLastStep(Long totpLastStep) { this.totpLastStep = totpLastStep; }
    public Instant getCreatedAt() { return createdAt; }
    /** The built-in Administrator always is one; other accounts only when created as administrator. */
    public boolean isAdmin() { return admin || isBuiltInAdmin(); }
    public boolean isBuiltInAdmin() { return ADMIN_KEY.equals(usernameKey); }
}
