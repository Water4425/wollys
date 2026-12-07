package org.Water4425.auth;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

public interface RememberTokenRepository extends JpaRepository<RememberToken, Long> {
    Optional<RememberToken> findByTokenHash(String tokenHash);

    @Transactional
    @Modifying
    @Query("delete from RememberToken t where t.tokenHash = :hash")
    void deleteByHash(String hash);

    @Transactional
    @Modifying
    @Query("delete from RememberToken t where t.userId = :userId")
    void deleteByUserId(Long userId);

    @Transactional
    @Modifying
    @Query("delete from RememberToken t where t.expiresAt < :now")
    void deleteExpired(Instant now);
}
