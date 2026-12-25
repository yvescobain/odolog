package com.odolog.app.user;

import com.odolog.app.common.config.JpaAuditingConfig;
import com.odolog.app.user.domain.SocialAccount;
import com.odolog.app.user.domain.SocialProvider;
import com.odolog.app.user.domain.User;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.boot.jdbc.test.autoconfigure.AutoConfigureTestDatabase;
import org.springframework.boot.jpa.test.autoconfigure.TestEntityManager;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DataJpaTest
@Import(JpaAuditingConfig.class)
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
class SocialAccountRepositoryTest {

    @Autowired
    private SocialAccountRepository socialAccountRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private TestEntityManager em;

    @Test
    @DisplayName("카카오 회원번호로 연결된 계정을 찾고, 대소문자가 다르거나 없는 번호는 찾지 않는다")
    void findByProviderUserId() {
        User user = em.persist(new User("a@odolog.com", "encoded-pw", "차주A"));
        em.persist(new SocialAccount(user, SocialProvider.KAKAO, "abc123"));
        em.flush();
        em.clear();

        assertThat(socialAccountRepository.findByProviderAndProviderUserId(SocialProvider.KAKAO, "abc123"))
                .hasValueSatisfying(found -> assertThat(found.getUser().getId()).isEqualTo(user.getId()));
        assertThat(socialAccountRepository.findByProviderAndProviderUserId(SocialProvider.KAKAO, "ABC123")).isEmpty();
        assertThat(socialAccountRepository.findByProviderAndProviderUserId(SocialProvider.KAKAO, "none")).isEmpty();
    }

    @Test
    @DisplayName("카카오 계정 하나를 두 사용자에게 연결할 수 없다")
    void oneSocialAccountPerUser() {
        User first = em.persist(new User("a@odolog.com", "encoded-pw", "차주A"));
        User second = em.persist(new User("b@odolog.com", "encoded-pw", "차주B"));
        socialAccountRepository.saveAndFlush(new SocialAccount(first, SocialProvider.KAKAO, "100"));

        assertThatThrownBy(() -> socialAccountRepository.saveAndFlush(
                new SocialAccount(second, SocialProvider.KAKAO, "100")))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_social_accounts_provider_user_id");
    }

    @Test
    @DisplayName("한 사용자에게 카카오 계정 둘을 연결할 수 없다")
    void oneKakaoPerUser() {
        User user = em.persist(new User("a@odolog.com", "encoded-pw", "차주A"));
        socialAccountRepository.saveAndFlush(new SocialAccount(user, SocialProvider.KAKAO, "100"));

        assertThatThrownBy(() -> socialAccountRepository.saveAndFlush(
                new SocialAccount(user, SocialProvider.KAKAO, "200")))
                .isInstanceOf(DataIntegrityViolationException.class)
                .hasMessageContaining("uk_social_accounts_user_provider");
    }

    @Test
    @DisplayName("사용자를 지우면 연결도 DB 가 함께 지운다 — 탈퇴가 이 표를 몰라도 되게")
    void deletedWithUser() {
        User user = em.persist(new User("a@odolog.com", "encoded-pw", "차주A"));
        em.persist(new SocialAccount(user, SocialProvider.KAKAO, "100"));
        em.flush();
        em.clear();

        userRepository.deleteById(user.getId());
        userRepository.flush();

        assertThat(socialAccountRepository.count()).isZero();
    }
}
