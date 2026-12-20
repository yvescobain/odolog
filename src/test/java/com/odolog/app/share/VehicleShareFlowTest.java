package com.odolog.app.share;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ApiException;
import com.odolog.app.common.exception.type.ForbiddenAccessException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.exception.type.TooManyRequestsException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.share.domain.VehicleInvitation;
import com.odolog.app.share.dto.response.InvitationPreviewResponse;
import com.odolog.app.share.dto.response.VehicleShareResponse;
import com.odolog.app.user.LinkToken;
import com.odolog.app.vehicle.domain.VehicleMember;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.FuelRecordService;
import com.odolog.app.fuel.dto.request.FuelRecordRegisterRequest;
import com.odolog.app.garage.VehicleListService;
import com.odolog.app.garage.VehicleRemovalService;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleMemberRepository;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.dto.request.UpdateOdometerRequest;
import com.odolog.app.vehicle.dto.request.VehicleRegisterRequest;
import com.odolog.app.vehicle.dto.response.VehicleResponse;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;

/**
 * 공유를 실제 DB 로. 초대 → 수락 → 기록 쓰기, 주인만의 일은 403, 남은 404, 차량 삭제·탈퇴의 연쇄
 * 이 클래스에 @Transactional 금지. 서비스 설정이 무시됨
 */
@SpringBootTest
class VehicleShareFlowTest {

    @Autowired
    private VehicleShareService shareService;

    @Autowired
    private VehicleService vehicleService;

    @Autowired
    private VehicleRemovalService vehicleRemovalService;

    @Autowired
    private VehicleListService vehicleListService;

    @Autowired
    private FuelRecordService fuelRecordService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private VehicleMemberRepository memberRepository;

    @Autowired
    private VehicleInvitationRepository invitationRepository;

    @Autowired
    private FuelRecordRepository fuelRecordRepository;

    @Autowired
    private com.odolog.app.common.auth.LoginAttemptLimiter rateLimiter;

    // 메일 대신 링크 토큰을 받음
    @MockitoBean
    private VehicleInvitationMailer mailer;

    private final List<String> sentTokens = new ArrayList<>();

    private User owner;
    private User friend;
    private User stranger;
    private Vehicle vehicle;

    @BeforeEach
    void setUp() {
        owner = userRepository.save(new User("owner@odolog.com", "hash", "주인"));
        friend = userRepository.save(new User("friend@odolog.com", "hash", "친구"));
        stranger = userRepository.save(new User("stranger@odolog.com", "hash", "남"));
        vehicle = vehicleService.register(owner.getId(),
                new VehicleRegisterRequest("12가3456", "현대", "아반떼", 2023, 1000));

        doAnswer(invocation -> sentTokens.add(invocation.getArgument(1)))
                .when(mailer).sendInvitation(anyString(), anyString(), anyString(), anyString(), anyInt(), any());
    }

    @AfterEach
    void tearDown() {
        fuelRecordRepository.deleteAll();
        invitationRepository.deleteAll();
        memberRepository.deleteAll();
        vehicleRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("초대를 수락하면 기록을 읽고 적고, 목록에 공유받은 차로 보인다")
    void acceptThenWrite() {
        VehicleResponse accepted = accept(friend);

        assertThat(accepted.role()).isEqualTo(VehicleResponse.MEMBER);
        assertThat(accepted.ownerNickname()).isEqualTo("주인");
        assertThat(invitationRepository.count()).isZero();

        fuelRecordService.register(friend.getId(), vehicle.getPublicId(),
                new FuelRecordRegisterRequest(LocalDate.now(), 1500, new BigDecimal("40"), 60000, null));
        assertThat(vehicleRepository.findById(vehicle.getId()).orElseThrow().getOdometer()).isEqualTo(1500);

        List<VehicleResponse> list = vehicleListService.findMyVehicles(friend.getId(), PageRequest.of(0, 20)).getContent();
        assertThat(list).extracting(VehicleResponse::id).containsExactly(vehicle.getPublicId());
        assertThat(list.get(0).role()).isEqualTo(VehicleResponse.MEMBER);
    }

    @Test
    @DisplayName("공유받은 사람이 주인만의 일을 하면 403, 공유받지 않은 사람은 404")
    void ownerOnlyIsForbiddenForMembers() {
        accept(friend);
        String id = vehicle.getPublicId();

        assertThatThrownBy(() -> vehicleRemovalService.delete(friend.getId(), id))
                .isInstanceOf(ForbiddenAccessException.class);
        assertThatThrownBy(() -> vehicleService.updateOdometer(friend.getId(), id, new UpdateOdometerRequest(500, true)))
                .isInstanceOf(ForbiddenAccessException.class);
        assertThatThrownBy(() -> shareService.find(friend.getId(), id))
                .isInstanceOf(ForbiddenAccessException.class);

        assertThatThrownBy(() -> vehicleService.findAccessibleVehicle(stranger.getId(), id))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> vehicleRemovalService.delete(stranger.getId(), id))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("링크는 한 번만 쓰이고, 다시 보내면 앞 링크는 못 쓴다")
    void linkIsSingleUse() {
        shareService.invite(owner.getId(), vehicle.getPublicId(), "friend@odolog.com");
        shareService.invite(owner.getId(), vehicle.getPublicId(), "FRIEND@odolog.com");
        String first = sentTokens.get(0);
        String second = sentTokens.get(1);

        assertThat(invitationRepository.count()).isEqualTo(1);
        assertCode(() -> shareService.accept(friend.getId(), first), ErrorCode.SHARE_LINK_INVALID);
        shareService.accept(friend.getId(), second);
        assertCode(() -> shareService.accept(friend.getId(), second), ErrorCode.SHARE_LINK_INVALID);
    }

    @Test
    @DisplayName("자기 주소로 초대하거나 자기 차의 링크를 수락하면 400")
    void selfShareIsRejected() {
        assertThatThrownBy(() -> shareService.invite(owner.getId(), vehicle.getPublicId(), "OWNER@odolog.com"))
                .isInstanceOf(InvalidRequestException.class);

        shareService.invite(owner.getId(), vehicle.getPublicId(), "someone@odolog.com");
        assertCode(() -> shareService.accept(owner.getId(), sentTokens.get(0)), ErrorCode.SHARE_SELF);
    }

    @Test
    @DisplayName("주인이 내보내거나 그 사람이 그만두면 다시 404")
    void removeAndLeave() {
        accept(friend);
        String memberId = shareService.find(owner.getId(), vehicle.getPublicId()).members().get(0).id();
        shareService.removeMember(owner.getId(), vehicle.getPublicId(), memberId);
        assertThatThrownBy(() -> vehicleService.findAccessibleVehicle(friend.getId(), vehicle.getPublicId()))
                .isInstanceOf(ResourceNotFoundException.class);

        accept(friend);
        shareService.leave(friend.getId(), vehicle.getPublicId());
        assertThat(memberRepository.count()).isZero();
    }

    @Test
    @DisplayName("차량을 지우거나 공유받은 사람이 탈퇴하면 공유도 DB 가 함께 지운다")
    void cascades() {
        accept(friend);
        shareService.invite(owner.getId(), vehicle.getPublicId(), "later@odolog.com");

        userRepository.deleteById(friend.getId());
        assertThat(memberRepository.count()).isZero();

        vehicleRemovalService.delete(owner.getId(), vehicle.getPublicId());
        assertThat(invitationRepository.count()).isZero();
    }

    @Test
    @DisplayName("관리 조회는 함께 쓰는 사람과 아직 유효한 초대만, 상한과 함께 준다")
    void findListsMembersAndLiveInvitations() {
        accept(friend);
        shareService.invite(owner.getId(), vehicle.getPublicId(), "waiting@odolog.com");
        invitationRepository.save(new VehicleInvitation(vehicle, "expired@odolog.com",
                LinkToken.hash("expired-token"), LocalDateTime.now().minusMinutes(1)));

        VehicleShareResponse shares = shareService.find(owner.getId(), vehicle.getPublicId());

        assertThat(shares.members()).extracting(VehicleShareResponse.Member::email).containsExactly("friend@odolog.com");
        assertThat(shares.members().get(0).nickname()).isEqualTo("친구");
        assertThat(shares.invitations()).extracting(VehicleShareResponse.Invitation::email)
                .containsExactly("waiting@odolog.com");
        assertThat(shares.limit()).isEqualTo(InputLimits.MAX_VEHICLE_MEMBERS);
    }

    @Test
    @DisplayName("관리 조회는 남의 차면 404")
    void findIsNotFoundForStrangers() {
        assertThatThrownBy(() -> shareService.find(stranger.getId(), vehicle.getPublicId()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("초대를 취소하면 그 링크는 못 쓰고, 없는 초대·남의 차 초대는 404")
    void cancelInvitation() {
        shareService.invite(owner.getId(), vehicle.getPublicId(), "friend@odolog.com");
        String invitationId = shareService.find(owner.getId(), vehicle.getPublicId()).invitations().get(0).id();

        shareService.cancelInvitation(owner.getId(), vehicle.getPublicId(), invitationId);

        assertCode(() -> shareService.accept(friend.getId(), sentTokens.get(0)), ErrorCode.SHARE_LINK_INVALID);
        assertCode(() -> shareService.cancelInvitation(owner.getId(), vehicle.getPublicId(), invitationId),
                ErrorCode.SHARE_NOT_FOUND);

        Vehicle other = vehicleService.register(stranger.getId(),
                new VehicleRegisterRequest("99하9999", "기아", "레이", 2020, 100));
        shareService.invite(owner.getId(), vehicle.getPublicId(), "again@odolog.com");
        String live = shareService.find(owner.getId(), vehicle.getPublicId()).invitations().get(0).id();
        assertCode(() -> shareService.cancelInvitation(stranger.getId(), other.getPublicId(), live),
                ErrorCode.SHARE_NOT_FOUND);
    }

    @Test
    @DisplayName("없는 사람을 내보내면 404, 주인은 그만둘 수 없어 400")
    void removeUnknownAndOwnerLeave() {
        assertCode(() -> shareService.removeMember(owner.getId(), vehicle.getPublicId(), "zzzzzzzzzzzz"),
                ErrorCode.SHARE_NOT_FOUND);
        assertCode(() -> shareService.leave(owner.getId(), vehicle.getPublicId()), ErrorCode.SHARE_SELF);
    }

    @Test
    @DisplayName("공유받지 않은 사람이 그만두기를 부르면 404")
    void strangerCannotLeave() {
        assertThatThrownBy(() -> shareService.leave(stranger.getId(), vehicle.getPublicId()))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    @DisplayName("공유받은 사람은 내보내기·초대 취소를 못 한다(403)")
    void memberCannotManage() {
        accept(friend);
        assertThatThrownBy(() -> shareService.invite(friend.getId(), vehicle.getPublicId(), "x@odolog.com"))
                .isInstanceOf(ForbiddenAccessException.class);
        assertThatThrownBy(() -> shareService.removeMember(friend.getId(), vehicle.getPublicId(), "zzzzzzzzzzzz"))
                .isInstanceOf(ForbiddenAccessException.class);
        assertThatThrownBy(() -> shareService.cancelInvitation(friend.getId(), vehicle.getPublicId(), "zzzzzzzzzzzz"))
                .isInstanceOf(ForbiddenAccessException.class);
    }

    @Test
    @DisplayName("수락 안내는 차량·주인을 밝히고, 내 차인지·이미 함께 쓰는지를 알려 준다")
    void preview() {
        shareService.invite(owner.getId(), vehicle.getPublicId(), "friend@odolog.com");
        String token = sentTokens.get(0);

        InvitationPreviewResponse forFriend = shareService.preview(friend.getId(), token);
        assertThat(forFriend.manufacturer()).isEqualTo("현대");
        assertThat(forFriend.modelName()).isEqualTo("아반떼");
        assertThat(forFriend.plateNumber()).isEqualTo("12가3456");
        assertThat(forFriend.ownerNickname()).isEqualTo("주인");
        assertThat(forFriend.mine()).isFalse();
        assertThat(forFriend.alreadyMember()).isFalse();

        assertThat(shareService.preview(owner.getId(), token).mine()).isTrue();
        assertThat(shareService.preview(owner.getId(), token).alreadyMember()).isFalse();

        memberRepository.save(new VehicleMember(vehicle, stranger));
        assertThat(shareService.preview(stranger.getId(), token).alreadyMember()).isTrue();
    }

    @Test
    @DisplayName("안내·수락은 엉뚱한 토큰과 만료된 링크를 같은 404 로 거절한다")
    void invalidAndExpiredLinks() {
        invitationRepository.save(new VehicleInvitation(vehicle, "friend@odolog.com",
                LinkToken.hash("expired-token"), LocalDateTime.now().minusSeconds(1)));

        assertCode(() -> shareService.preview(friend.getId(), "no-such-token"), ErrorCode.SHARE_LINK_INVALID);
        assertCode(() -> shareService.preview(friend.getId(), "expired-token"), ErrorCode.SHARE_LINK_INVALID);
        assertCode(() -> shareService.accept(friend.getId(), "no-such-token"), ErrorCode.SHARE_LINK_INVALID);
        assertCode(() -> shareService.accept(friend.getId(), "expired-token"), ErrorCode.SHARE_LINK_INVALID);
        assertThat(memberRepository.count()).isZero();
    }

    @Test
    @DisplayName("이미 함께 쓰는 사람이 링크를 또 열면 멤버는 그대로 하나, 링크만 지운다")
    void acceptWhenAlreadyMember() {
        accept(friend);
        VehicleResponse again = accept(friend);

        assertThat(again.role()).isEqualTo(VehicleResponse.MEMBER);
        assertThat(memberRepository.count()).isEqualTo(1);
        assertThat(invitationRepository.count()).isZero();
    }

    @Test
    @DisplayName("함께 쓰는 사람과 대기 중 초대를 합쳐 상한이면 새 초대는 409")
    void inviteRespectsMemberLimit() {
        fillMembers(InputLimits.MAX_VEHICLE_MEMBERS);

        assertCode(() -> shareService.invite(owner.getId(), vehicle.getPublicId(), "one-more@odolog.com"),
                ErrorCode.SHARE_MEMBER_LIMIT);
        assertThat(invitationRepository.count()).isZero();
    }

    @Test
    @DisplayName("같은 주소로 다시 보내는 것은 자리를 하나만 쓴다 — 앞 초대를 지우고 센다")
    void resendDoesNotTakeAnotherSeat() {
        fillMembers(InputLimits.MAX_VEHICLE_MEMBERS - 1);
        shareService.invite(owner.getId(), vehicle.getPublicId(), "last@odolog.com");

        shareService.invite(owner.getId(), vehicle.getPublicId(), "last@odolog.com");

        assertThat(invitationRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("링크를 받은 뒤 자리가 다 차면 수락은 409, 링크는 남는다")
    void acceptRespectsMemberLimit() {
        shareService.invite(owner.getId(), vehicle.getPublicId(), "friend@odolog.com");
        fillMembers(InputLimits.MAX_VEHICLE_MEMBERS);

        assertCode(() -> shareService.accept(friend.getId(), sentTokens.get(0)), ErrorCode.SHARE_MEMBER_LIMIT);
        assertThat(invitationRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("초대 메일은 주인 닉네임·차 이름·유효 기간을 싣고, 한 계정의 초대가 너무 많으면 429")
    void inviteMailAndRateLimit() {
        shareService.invite(owner.getId(), vehicle.getPublicId(), "friend@odolog.com");
        org.mockito.Mockito.verify(mailer).sendInvitation(org.mockito.ArgumentMatchers.eq("friend@odolog.com"),
                anyString(), org.mockito.ArgumentMatchers.eq("주인"), org.mockito.ArgumentMatchers.eq("현대 아반떼"),
                org.mockito.ArgumentMatchers.eq(VehicleShareService.VALID_DAYS), any());

        assertThatThrownBy(() -> {
            for (int i = 0; i < 20; i++) {
                shareService.invite(owner.getId(), vehicle.getPublicId(), "spam@odolog.com");
            }
        }).isInstanceOfSatisfying(TooManyRequestsException.class,
                e -> assertThat(e.getCode()).isEqualTo(ErrorCode.TOO_MANY_SHARE_INVITES));
    }

    @Test
    @DisplayName("하루 초대 한도를 넘으면 429 SHARE_INVITE_DAILY_LIMIT, 메일은 나가지 않는다")
    void dailyInviteLimit() {
        for (int i = 0; i < VehicleShareService.DAILY_INVITES; i++) {
            rateLimiter.acquireDaily(VehicleShareService.DAILY_LIMIT_PREFIX + owner.getId(),
                    VehicleShareService.DAILY_INVITES, ErrorCode.SHARE_INVITE_DAILY_LIMIT, "하루 한도.");
        }

        assertThatThrownBy(() -> shareService.invite(owner.getId(), vehicle.getPublicId(), "friend@odolog.com"))
                .isInstanceOfSatisfying(TooManyRequestsException.class,
                        e -> assertThat(e.getCode()).isEqualTo(ErrorCode.SHARE_INVITE_DAILY_LIMIT));
        assertThat(sentTokens).isEmpty();
        assertThat(invitationRepository.count()).isZero();
    }

    private void fillMembers(int count) {
        for (int i = 0; i < count; i++) {
            User user = userRepository.save(new User("member" + i + "@odolog.com", "hash", "멤버" + i));
            memberRepository.save(new VehicleMember(vehicle, user));
        }
    }

    private VehicleResponse accept(User user) {
        shareService.invite(owner.getId(), vehicle.getPublicId(), user.getEmail());
        return shareService.accept(user.getId(), sentTokens.get(sentTokens.size() - 1));
    }

    private static void assertCode(Runnable action, ErrorCode code) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ApiException.class,
                e -> assertThat(e.getCode()).isEqualTo(code));
    }
}
