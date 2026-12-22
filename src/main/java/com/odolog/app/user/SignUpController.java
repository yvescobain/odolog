package com.odolog.app.user;

import com.odolog.app.common.auth.ClientIp;
import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.auth.MailRequestLimiter;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.user.domain.User;
import com.odolog.app.user.dto.request.SignUpRequest;
import com.odolog.app.user.dto.request.SignUpVerificationRequest;
import com.odolog.app.user.dto.response.UserResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 회원가입 둘. 확인 링크 요청 → 링크에서 가입 완료 */
@RestController
@RequestMapping("/api/users")
public class SignUpController {

    /** 주소마다 다른 대량 요청 차단. 주소별 키(signup:)만으로는 매번 새 키라 못 막음 */
    private static final String IP_KEY_PREFIX = "signup-ip:";

    private final SignUpService signUpService;
    private final LoginService loginService;
    private final LoginAttemptLimiter attemptLimiter;
    private final MailRequestLimiter mailRequestLimiter;

    public SignUpController(SignUpService signUpService, LoginService loginService,
                            LoginAttemptLimiter attemptLimiter,
                            MailRequestLimiter mailRequestLimiter) {
        this.signUpService = signUpService;
        this.loginService = loginService;
        this.attemptLimiter = attemptLimiter;
        this.mailRequestLimiter = mailRequestLimiter;
    }

    /** 가입 여부와 무관하게 204. 한도도 주소와 무관하게 같아 가입 여부를 알려주지 않음 */
    @PostMapping("/signup-verification")
    public ResponseEntity<Void> requestVerification(@Valid @RequestBody SignUpVerificationRequest request,
                                                    HttpServletRequest httpRequest) {
        String clientIp = ClientIp.of(httpRequest);
        String ipKey = IP_KEY_PREFIX + clientIp;
        attemptLimiter.acquire(ipKey, ErrorCode.TOO_MANY_SIGNUP_ATTEMPTS, "회원가입 요청이 너무 많습니다.");
        try {
            mailRequestLimiter.acquire("signup", request.email(), clientIp);
            try {
                signUpService.request(request.email(), request.language(), clientIp);
            } catch (TooManyRequestsException e) {
                mailRequestLimiter.refund(clientIp);
                throw e;
            }
        } catch (TooManyRequestsException e) {
            // 메일이 나가지 않은 시도는 IP 집계에서 되돌림. 남이 잠근 동안 다시 누른 횟수로 자기 IP 까지 잠기지 않게
            attemptLimiter.refund(ipKey);
            throw e;
        }

        return ResponseEntity.noContent().build();
    }

    /** 링크를 연 사람이 주소 주인. 계정을 만들고 그대로 로그인 */
    @PostMapping
    public ResponseEntity<UserResponse> complete(@Valid @RequestBody SignUpRequest request,
                                                 HttpServletRequest httpRequest) {
        User user = signUpService.complete(request);
        loginService.startSession(user, httpRequest);

        return ResponseEntity.status(HttpStatus.CREATED).body(UserResponse.from(user));
    }
}
