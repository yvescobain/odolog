package com.odolog.app.user;

import com.odolog.app.user.domain.SocialAccount;
import com.odolog.app.user.domain.SocialProvider;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SocialAccountRepository extends JpaRepository<SocialAccount, Long> {

    /** 그쪽 회원번호로 이미 연결된 계정 찾기 */
    Optional<SocialAccount> findByProviderAndProviderUserId(SocialProvider provider, String providerUserId);
}
