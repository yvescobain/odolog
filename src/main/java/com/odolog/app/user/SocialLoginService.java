package com.odolog.app.user;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.user.domain.SocialAccount;
import com.odolog.app.user.domain.SocialProvider;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SocialSignUpRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Optional;

/** 외부 로그인이 확인해 준 사람을 우리 계정과 잇는 일. 어느 곳이든 같은 규칙. 그쪽과의 통신은 SocialClient */
@Service
@Transactional(readOnly = true)
public class SocialLoginService {

    /** 외부 로그인에서 돌아온 사람을 어떻게 할지 */
    public enum Outcome {
        LOGGED_IN,
        /** 처음 온 사람. 닉네임을 받고 가입 */
        SIGNUP_REQUIRED,
        /** 믿을 수 있는 이메일이 없음 */
        EMAIL_REQUIRED,
        /** 같은 이메일의 계정이 이미 그쪽의 다른 계정과 연결됨 */
        LINKED_TO_ANOTHER
    }

    /** 내 정보에서 시작한 연결의 결과 */
    public enum LinkOutcome {
        LINKED,
        /** 그쪽 계정이 이미 다른 오도로그 계정의 것 */
        TAKEN,
        /** 내 계정에 이미 그쪽의 다른 계정이 연결됨 */
        LINKED_TO_ANOTHER,
        /** 그쪽에 다녀온 사이 비밀번호가 바뀜 */
        PASSWORD_CHANGED
    }

    /** user 는 LOGGED_IN 일 때만 */
    public record Result(Outcome outcome, User user) {
    }

    private final SocialAccountRepository socialAccountRepository;
    private final UserRepository userRepository;
    private final SignUpTokenRepository signUpTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final TransactionTemplate transactionTemplate;

    public SocialLoginService(SocialAccountRepository socialAccountRepository, UserRepository userRepository,
                              SignUpTokenRepository signUpTokenRepository, PasswordEncoder passwordEncoder,
                              PlatformTransactionManager transactionManager) {
        this.socialAccountRepository = socialAccountRepository;
        this.userRepository = userRepository;
        this.signUpTokenRepository = signUpTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
    }

    /** 연결된 계정 → 같은 이메일의 계정(연결하고 로그인) → 새 가입 순서로 찾음 */
    @Transactional
    public Result findOrLink(SocialProfile profile) {
        Optional<SocialAccount> linked =
                socialAccountRepository.findByProviderAndProviderUserId(profile.provider(), profile.id());
        if (linked.isPresent()) {
            return new Result(Outcome.LOGGED_IN, linked.get().getUser());
        }

        // 그쪽이 본인 확인한 주소만 여기 옴(SocialProfile). 우리가 받지 않는 모양의 주소도 거절
        String email = profile.verifiedEmail();
        if (email == null || email.length() > InputLimits.MAX_EMAIL_LENGTH || !email.matches(InputLimits.EMAIL_CHARS)) {
            return new Result(Outcome.EMAIL_REQUIRED, null);
        }

        // 사용자 행 잠금. 탈퇴·재설정과 겹치면 늦은 쪽이 앞선 쪽의 결과를 봄
        Optional<User> sameEmail = userRepository.findLockedByEmail(email);
        if (sameEmail.isEmpty()) {
            return new Result(Outcome.SIGNUP_REQUIRED, null);
        }

        User user = sameEmail.get();
        if (socialAccountRepository.existsByUserIdAndProvider(user.getId(), profile.provider())) {
            return new Result(Outcome.LINKED_TO_ANOTHER, null);
        }
        socialAccountRepository.save(new SocialAccount(user, profile.provider(), profile.id()));
        return new Result(Outcome.LOGGED_IN, user);
    }

    /** 세션을 만든 뒤의 재확인. 그 사이 탈퇴·재설정이 끝났으면 그쪽의 세션 끊기를 이미 지나친 세션 */
    public boolean isLinked(Long userId, SocialProfile profile) {
        return socialAccountRepository.existsByUserIdAndProviderAndProviderUserId(
                userId, profile.provider(), profile.id());
    }

    public boolean hasLinked(Long userId, SocialProvider provider) {
        return socialAccountRepository.existsByUserIdAndProvider(userId, provider);
    }

    /**
     * 로그인한 계정에 연결. 본인이 비밀번호로 확인했으므로 그쪽 이메일은 보지 않음
     * 첫 조회가 사용자 행 잠금. 그 사이 끝난 재설정이 끊어 둔 연결을 되살리지 않게
     */
    @Transactional
    public LinkOutcome link(Long userId, String passwordFingerprint, SocialProfile profile) {
        Optional<User> user = userRepository.findLockedById(userId);
        if (user.isEmpty() || !fingerprint(user.get().getPassword()).equals(passwordFingerprint)) {
            return LinkOutcome.PASSWORD_CHANGED;
        }

        Optional<SocialAccount> existing =
                socialAccountRepository.findByProviderAndProviderUserId(profile.provider(), profile.id());
        if (existing.isPresent()) {
            return existing.get().getUser().getId().equals(userId) ? LinkOutcome.LINKED : LinkOutcome.TAKEN;
        }
        if (hasLinked(userId, profile.provider())) {
            return LinkOutcome.LINKED_TO_ANOTHER;
        }
        socialAccountRepository.save(new SocialAccount(user.get(), profile.provider(), profile.id()));
        return LinkOutcome.LINKED;
    }

    /** 연결 끊기. 부르는 쪽이 비밀번호를 확인한 뒤라 들어올 길이 남아 있는 계정뿐 */
    @Transactional
    public void unlink(Long userId, SocialProvider provider) {
        socialAccountRepository.deleteByUserIdAndProvider(userId, provider);
    }

    /** 비밀번호가 그대로인지 맞춰 볼 값. 해시 자체를 세션에 두지 않으려고 한 번 더 해시 */
    static String fingerprint(String passwordHash) {
        return LinkToken.hash(passwordHash);
    }

    /**
     * 외부 로그인으로 새 가입. 이메일은 요청이 아니라 세션에 둔 그쪽의 답에서
     * 비밀번호는 아무도 모르는 값. 필요하면 재설정 메일로 정함
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public User signUp(SocialProfile profile, SocialSignUpRequest request) {
        String email = profile.verifiedEmail();
        User user = new User(email, "", InputText.required(request.nickname(), "nickname"));
        UserService.applyInitialSettings(user, request.language(), request.timeZone(), request.currency(), request.unitSystem());
        UserService.applyCompanion(user, request.companionShape(), request.companionColor());

        // 이미 있는 주소는 BCrypt 전에 거절. 저장 직전의 경합은 유니크 제약이 막음
        rejectTakenEmail(email);
        // 진짜 BCrypt 해시여야 함. 다른 모양이면 비밀번호 로그인이 바로 실패해 응답 시간으로 구별됨
        user.useUnknownPassword(passwordEncoder.encode(LinkToken.generate()));

        return transactionTemplate.execute(status -> {
            rejectTakenEmail(email);
            signUpTokenRepository.deleteByEmail(email);
            User saved = userRepository.save(user);
            socialAccountRepository.save(new SocialAccount(saved, profile.provider(), profile.id()));
            return saved;
        });
    }

    private void rejectTakenEmail(String email) {
        if (userRepository.existsByEmail(email)) {
            throw new ConflictException(ErrorCode.EMAIL_DUPLICATE, "이미 가입된 이메일입니다.");
        }
    }
}
