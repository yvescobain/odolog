package com.odolog.app.share;

import com.odolog.app.common.auth.LoginAttemptLimiter;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.share.domain.VehicleInvitation;
import com.odolog.app.share.dto.response.InvitationPreviewResponse;
import com.odolog.app.share.dto.response.VehicleShareResponse;
import com.odolog.app.user.LinkToken;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleMemberRepository;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.domain.VehicleMember;
import com.odolog.app.vehicle.dto.response.VehicleResponse;
import org.hibernate.Hibernate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 차량 공유. 주인이 주소로 초대 → 받은 사람이 링크를 열고 로그인해 수락 → 기록을 함께 읽고 적음
 * 초대는 받는 주소의 가입 여부와 무관하게 같은 동작(규칙 15). 링크를 가진 사람이 그 주소의 주인
 * 잠금 순서는 차량 행 → 초대 행(보내기·수락 공통)
 */
@Service
@Transactional(readOnly = true)
public class VehicleShareService {

    /** 링크 유효 기간(일). 가족에게 보내고 며칠 뒤 여는 일이 흔해 가입 링크보다 길게 */
    public static final int VALID_DAYS = 7;

    /** 한 계정이 보내는 초대 메일 폭주 방지. 세션 사용자 id 기준 */
    static final String RATE_LIMIT_PREFIX = "share-invite:";
    /** 하루 한도의 키. 10분 한도만이면 계정 하나로 하루 1,400통이라 발송 평판이 걸림 */
    static final String DAILY_LIMIT_PREFIX = "share-invite-day:";
    /** 한 계정이 하루에 보내는 초대 수. 가족·지인에게 보내기엔 넉넉하고 스팸으로는 적게 */
    public static final int DAILY_INVITES = 30;

    private final VehicleService vehicleService;
    private final VehicleRepository vehicleRepository;
    private final VehicleMemberRepository memberRepository;
    private final VehicleInvitationRepository invitationRepository;
    private final UserRepository userRepository;
    private final VehicleInvitationMailer mailer;
    private final LoginAttemptLimiter rateLimiter;
    private final TransactionTemplate transactionTemplate;
    private final Clock clock;

    // 스프링이 쓸 생성자 지정. 아래 생성자는 테스트의 시계 주입용
    @Autowired
    public VehicleShareService(VehicleService vehicleService, VehicleRepository vehicleRepository,
                               VehicleMemberRepository memberRepository,
                               VehicleInvitationRepository invitationRepository, UserRepository userRepository,
                               VehicleInvitationMailer mailer, LoginAttemptLimiter rateLimiter,
                               PlatformTransactionManager transactionManager) {
        this(vehicleService, vehicleRepository, memberRepository, invitationRepository, userRepository, mailer,
                rateLimiter, transactionManager, Clock.systemDefaultZone());
    }

    VehicleShareService(VehicleService vehicleService, VehicleRepository vehicleRepository,
                        VehicleMemberRepository memberRepository,
                        VehicleInvitationRepository invitationRepository, UserRepository userRepository,
                        VehicleInvitationMailer mailer, LoginAttemptLimiter rateLimiter,
                        PlatformTransactionManager transactionManager, Clock clock) {
        this.vehicleService = vehicleService;
        this.vehicleRepository = vehicleRepository;
        this.memberRepository = memberRepository;
        this.invitationRepository = invitationRepository;
        this.userRepository = userRepository;
        this.mailer = mailer;
        this.rateLimiter = rateLimiter;
        this.transactionTemplate = new TransactionTemplate(transactionManager);
        this.clock = clock;
    }

    /** 주인만. 함께 쓰는 사람과 아직 수락하지 않은 초대 */
    public VehicleShareResponse find(Long requesterId, String vehicleId) {
        Vehicle vehicle = vehicleService.findOwnedVehicle(requesterId, vehicleId);
        LocalDateTime now = LocalDateTime.now(clock);

        List<VehicleShareResponse.Member> members = memberRepository.findByVehicleIdOrderByIdAsc(vehicle.getId())
                .stream()
                .map(member -> new VehicleShareResponse.Member(member.getPublicId(),
                        member.getUser().getNickname(), member.getUser().getEmail()))
                .toList();
        List<VehicleShareResponse.Invitation> invitations = invitationRepository
                .findByVehicleIdAndExpiresAtAfterOrderByIdAsc(vehicle.getId(), now)
                .stream()
                .map(invitation -> new VehicleShareResponse.Invitation(invitation.getPublicId(),
                        invitation.getEmail(), invitation.getExpiresAt()))
                .toList();
        return new VehicleShareResponse(members, invitations, InputLimits.MAX_VEHICLE_MEMBERS);
    }

    /**
     * 주소로 초대 링크. 가입된 주소든 아니든 같은 동작이라 응답이 존재를 말하지 않음
     * 같은 주소로 다시 보내면 앞 링크는 지움
     */
    @Transactional
    public void invite(Long requesterId, String vehicleId, String email) {
        rateLimiter.acquire(RATE_LIMIT_PREFIX + requesterId,
                ErrorCode.TOO_MANY_SHARE_INVITES, "공유 초대가 너무 많습니다.");
        try {
            rateLimiter.acquireDaily(DAILY_LIMIT_PREFIX + requesterId, DAILY_INVITES,
                    ErrorCode.SHARE_INVITE_DAILY_LIMIT, "공유 초대는 하루 " + DAILY_INVITES + "통까지입니다.");
        } catch (TooManyRequestsException e) {
            // 하루 한도로 거절된 시도는 10분 한도에서 되돌림. 내일 첫 시도가 오늘 누른 횟수로 막히지 않게
            rateLimiter.refund(RATE_LIMIT_PREFIX + requesterId);
            throw e;
        }
        mailer.requireCapacity();

        // 첫 조회가 차량 행 잠금. 수락·내보내기·차량 삭제와 한 줄로 세움
        Vehicle vehicle = vehicleService.findOwnedVehicleForUpdate(requesterId, vehicleId);
        User owner = vehicle.getOwner();

        // 같은 주소인지는 DB 가 판단(대소문자·전각을 같게 봄). 자기 주소라 알려도 됨
        boolean self = userRepository.findByEmail(email)
                .map(user -> user.getId().equals(requesterId))
                .orElse(false);
        if (self) {
            throw new InvalidRequestException(ErrorCode.SHARE_SELF, "자기 차는 자신에게 공유할 수 없습니다.", "email");
        }

        LocalDateTime now = LocalDateTime.now(clock);
        invitationRepository.deleteExpired(vehicle.getId(), now);
        invitationRepository.deleteByVehicleIdAndEmail(vehicle.getId(), email);
        long used = memberRepository.countByVehicleId(vehicle.getId())
                + invitationRepository.countByVehicleId(vehicle.getId());
        if (used >= InputLimits.MAX_VEHICLE_MEMBERS) {
            throw new ConflictException(ErrorCode.SHARE_MEMBER_LIMIT,
                    "차 한 대는 %d명까지 함께 쓸 수 있습니다.".formatted(InputLimits.MAX_VEHICLE_MEMBERS));
        }

        String token = LinkToken.generate();
        invitationRepository.save(new VehicleInvitation(vehicle, email, LinkToken.hash(token), now.plusDays(VALID_DAYS)));
        mailer.sendInvitation(email, token, owner.getNickname(),
                vehicle.getManufacturer() + " " + vehicle.getModelName(), VALID_DAYS, owner.getLanguage());
    }

    @Transactional
    public void cancelInvitation(Long requesterId, String vehicleId, String invitationId) {
        Vehicle vehicle = vehicleService.findOwnedVehicleForUpdate(requesterId, vehicleId);
        if (invitationRepository.deleteByPublicIdAndVehicleId(invitationId, vehicle.getId()) == 0) {
            throw notFound(invitationId);
        }
    }

    /** 주인이 내보냄. 차량 행을 잠가 그 사람의 기록 쓰기가 끝난 뒤에 지움 */
    @Transactional
    public void removeMember(Long requesterId, String vehicleId, String memberId) {
        Vehicle vehicle = vehicleService.findOwnedVehicleForUpdate(requesterId, vehicleId);
        if (memberRepository.deleteByPublicIdAndVehicleId(memberId, vehicle.getId()) == 0) {
            throw notFound(memberId);
        }
    }

    /** 공유받은 사람이 그만둠. 주인은 그만둘 수 없음(차를 지우거나 그대로 둠) */
    @Transactional
    public void leave(Long requesterId, String vehicleId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicleForUpdate(requesterId, vehicleId);
        if (vehicle.getOwner().getId().equals(requesterId)) {
            throw new InvalidRequestException(ErrorCode.SHARE_SELF, "자기 차의 공유는 그만둘 수 없습니다.");
        }
        memberRepository.deleteByVehicleIdAndUserId(vehicle.getId(), requesterId);
    }

    /** 수락 화면의 안내. 링크를 가진 로그인 사용자에게만 */
    public InvitationPreviewResponse preview(Long requesterId, String token) {
        VehicleInvitation invitation = invitationRepository
                .findUsableWithVehicle(LinkToken.hash(token), LocalDateTime.now(clock))
                .orElseThrow(VehicleShareService::invalidLink);
        Vehicle vehicle = invitation.getVehicle();
        boolean mine = vehicle.getOwner().getId().equals(requesterId);

        return new InvitationPreviewResponse(vehicle.getManufacturer(), vehicle.getModelName(),
                vehicle.getPlateNumber(), vehicle.getOwner().getNickname(), mine,
                !mine && memberRepository.existsByVehicleIdAndUserId(vehicle.getId(), requesterId));
    }

    /**
     * 수락. 링크는 한 번만. 이미 함께 쓰는 차면 링크만 지우고 그대로
     * 초대의 차량을 잠금 없이 먼저 찾고, 새 트랜잭션의 첫 조회로 그 차량 행을 잠금(보내기와 같은 순서)
     */
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    public VehicleResponse accept(Long requesterId, String token) {
        String tokenHash = LinkToken.hash(token);
        Long vehicleDbId = invitationRepository.findUsableVehicleId(tokenHash, LocalDateTime.now(clock))
                .orElseThrow(VehicleShareService::invalidLink);

        return transactionTemplate.execute(status -> {
            Vehicle vehicle = vehicleRepository.findLockedById(vehicleDbId).orElseThrow(VehicleShareService::invalidLink);
            // 잠금을 기다리는 사이 쓰였거나 취소된 링크 거름
            VehicleInvitation invitation = invitationRepository.findByTokenHash(tokenHash)
                    .filter(found -> found.isUsable(LocalDateTime.now(clock)))
                    .filter(found -> found.getVehicle().getId().equals(vehicle.getId()))
                    .orElseThrow(VehicleShareService::invalidLink);

            if (vehicle.getOwner().getId().equals(requesterId)) {
                throw new InvalidRequestException(ErrorCode.SHARE_SELF, "자기 차의 초대는 수락할 수 없습니다.");
            }
            if (!memberRepository.existsByVehicleIdAndUserId(vehicle.getId(), requesterId)) {
                if (memberRepository.countByVehicleId(vehicle.getId()) >= InputLimits.MAX_VEHICLE_MEMBERS) {
                    throw new ConflictException(ErrorCode.SHARE_MEMBER_LIMIT,
                            "차 한 대는 %d명까지 함께 쓸 수 있습니다.".formatted(InputLimits.MAX_VEHICLE_MEMBERS));
                }
                memberRepository.save(new VehicleMember(vehicle, userRepository.getReferenceById(requesterId)));
            }
            invitationRepository.delete(invitation);

            Hibernate.initialize(vehicle.getOwner());
            return VehicleResponse.of(vehicle, requesterId);
        });
    }

    /** 만료·사용·취소를 가르지 않음. 로그인한 채로 여는 링크라 401(세션 만료로 읽힘) 대신 404 */
    private static ResourceNotFoundException invalidLink() {
        return new ResourceNotFoundException(ErrorCode.SHARE_LINK_INVALID, "공유 초대 링크가 만료되었거나 이미 사용되었습니다.");
    }

    private static ResourceNotFoundException notFound(String id) {
        return new ResourceNotFoundException(ErrorCode.SHARE_NOT_FOUND, "존재하지 않는 공유입니다: " + id);
    }
}
