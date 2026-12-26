package com.odolog.app.user;

import com.odolog.app.user.domain.SocialAccount;
import com.odolog.app.user.domain.SocialProvider;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SocialAccountRepository extends JpaRepository<SocialAccount, Long> {

    /** 그쪽 회원번호로 이미 연결된 계정 찾기. 트랜잭션 밖에서 응답을 만들어 사용자도 같이 읽음 */
    @EntityGraph(attributePaths = "user")
    Optional<SocialAccount> findByProviderAndProviderUserId(SocialProvider provider, String providerUserId);

    boolean existsByUserIdAndProvider(Long userId, SocialProvider provider);

    boolean existsByUserIdAndProviderAndProviderUserId(Long userId, SocialProvider provider, String providerUserId);

    /** 비밀번호 재설정 때. 메일함을 잠깐 가졌던 사람이 자기 외부 로그인을 연결해 둔 것까지 끊음 */
    @Modifying
    @Query("delete from SocialAccount s where s.user.id = :userId")
    int deleteByUserId(@Param("userId") Long userId);

    /** 내 정보의 연결 끊기 */
    @Modifying
    @Query("delete from SocialAccount s where s.user.id = :userId and s.provider = :provider")
    int deleteByUserIdAndProvider(@Param("userId") Long userId, @Param("provider") SocialProvider provider);
}
