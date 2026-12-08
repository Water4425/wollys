package org.Water4425.admin;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InviteRepository extends JpaRepository<Invite, Long> {
    Optional<Invite> findByTokenHash(String tokenHash);

    List<Invite> findTop50ByOrderByCreatedAtDesc();

    /** Marks the invite used if it is still unused and not expired. Returns 1 when it worked, else 0. */
    @Modifying
    @Query("update Invite i set i.usedAt = :now, i.usedBy = :username "
            + "where i.tokenHash = :hash and i.usedAt is null and i.expiresAt > :now")
    int claim(@Param("hash") String hash, @Param("now") Instant now, @Param("username") String username);

    /** Deletes the invites that can no longer be used (used or expired). Returns how many. */
    @Modifying
    @Query("delete from Invite i where i.usedAt is not null or i.expiresAt <= :now")
    int deleteFinished(@Param("now") Instant now);
}
