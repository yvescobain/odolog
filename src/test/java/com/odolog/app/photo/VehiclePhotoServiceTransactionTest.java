package com.odolog.app.photo;

import com.odolog.app.account.AccountWithdrawalService;
import com.odolog.app.account.dto.request.WithdrawRequest;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ApiException;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.garage.VehicleRemovalService;
import com.odolog.app.photo.domain.PhotoTarget;
import com.odolog.app.photo.domain.RecordPhoto;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleMemberRepository;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.domain.VehicleMember;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** 실제 DB 로. 연쇄 삭제·유니크 제약·잠금은 DB 만 지킴. @Transactional 금지 */
@SpringBootTest
class VehiclePhotoServiceTransactionTest {

    private static final byte[] FIRST = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1};
    private static final byte[] SECOND = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 2};

    @Autowired
    private VehiclePhotoService vehiclePhotoService;

    @Autowired
    private RecordPhotoService recordPhotoService;

    @Autowired
    private VehiclePhotoRepository vehiclePhotoRepository;

    @Autowired
    private RecordPhotoRepository recordPhotoRepository;

    @Autowired
    private ExpenseRepository expenseRepository;

    @Autowired
    private VehicleRemovalService vehicleRemovalService;

    @Autowired
    private AccountWithdrawalService accountWithdrawalService;

    @Autowired
    private VehicleMemberRepository memberRepository;

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private User owner;
    private Vehicle vehicle;

    @BeforeEach
    void setUp() {
        owner = userRepository.save(new User("mycar@odolog.com", passwordEncoder.encode("secret"), "차주"));
        vehicle = vehicleRepository.save(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
    }

    @AfterEach
    void tearDown() {
        recordPhotoRepository.deleteAllInBatch();
        expenseRepository.deleteAll();
        memberRepository.deleteAll();
        vehicleRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("올리면 차량이 그 사진을 가리키고, 바꾸면 한 장만 남고 옛 주소로는 404, 지우면 비고 두 번 지워도 괜찮다")
    void replaceAndDelete() {
        String first = upload(FIRST);
        assertThat(content(first)).isEqualTo(FIRST);
        assertThat(savedPhotoId()).isEqualTo(first);

        String second = upload(SECOND);
        assertThat(second).isNotEqualTo(first);
        assertThat(content(second)).isEqualTo(SECOND);
        assertThat(vehiclePhotoRepository.count()).isEqualTo(1);
        assertThatThrownBy(() -> content(first)).extracting(e -> ((ApiException) e).getCode())
                .isEqualTo(ErrorCode.PHOTO_NOT_FOUND);

        assertThat(vehiclePhotoService.delete(owner.getId(), vehicle.getPublicId()).photoId()).isNull();
        assertThat(vehiclePhotoService.delete(owner.getId(), vehicle.getPublicId()).photoId()).isNull();
        assertThat(savedPhotoId()).isNull();
        assertThat(vehiclePhotoRepository.count()).isZero();
    }

    @Test
    @DisplayName("공유받은 사람은 보기만 하고, 남에게는 차가 없는 것과 같다")
    void access() {
        String photo = upload(FIRST);
        User member = userRepository.save(new User("friend@odolog.com", "hash", "친구"));
        User stranger = userRepository.save(new User("stranger@odolog.com", "hash", "남"));
        memberRepository.save(new VehicleMember(vehicle, member));

        assertThat(vehiclePhotoService.findContent(member.getId(), vehicle.getPublicId(), photo)).isEqualTo(FIRST);
        assertCode(ErrorCode.FORBIDDEN, () -> vehiclePhotoService.replace(member.getId(), vehicle.getPublicId(), SECOND));
        assertCode(ErrorCode.FORBIDDEN, () -> vehiclePhotoService.delete(member.getId(), vehicle.getPublicId()));

        // 자기 차 경로에 남의 사진 번호
        Vehicle other = vehicleRepository.save(new Vehicle(stranger, "34나5678", "기아", "K5", 2021));
        assertCode(ErrorCode.VEHICLE_NOT_FOUND,
                () -> vehiclePhotoService.findContent(stranger.getId(), vehicle.getPublicId(), photo));
        assertCode(ErrorCode.PHOTO_NOT_FOUND,
                () -> vehiclePhotoService.findContent(stranger.getId(), other.getPublicId(), photo));
        assertThat(content(photo)).isEqualTo(FIRST);
    }

    @Test
    @DisplayName("JPEG 가 아니면 400 이고 있던 사진은 그대로")
    void invalidKeepsOld() {
        String photo = upload(FIRST);
        assertCode(ErrorCode.PHOTO_INVALID,
                () -> vehiclePhotoService.replace(owner.getId(), vehicle.getPublicId(), new byte[] {1, 2, 3, 4}));
        assertThat(savedPhotoId()).isEqualTo(photo);
        assertThat(content(photo)).isEqualTo(FIRST);
    }

    @Test
    @DisplayName("계정 총량은 영수증 사진과 합쳐 센다. 가득 차도 있던 사진을 바꾸는 것은 되고, 새로 붙이는 것은 양쪽 다 막는다")
    void sharesTotalWithReceipts() {
        Expense expense = expenseRepository.save(new Expense(vehicle, ExpenseCategory.TOLL, 3000, "KRW",
                LocalDate.of(2025, 1, 3), null));
        String photo = upload(FIRST);
        List<RecordPhoto> receipts = new ArrayList<>();
        for (int i = 0; i < InputLimits.MAX_PHOTOS_PER_USER - 1; i++) {
            receipts.add(RecordPhoto.of(expense, FIRST));
        }
        recordPhotoRepository.saveAll(receipts);

        Expense another = expenseRepository.save(new Expense(vehicle, ExpenseCategory.WASH, 1000, "KRW",
                LocalDate.of(2025, 1, 4), null));
        assertCode(ErrorCode.PHOTO_TOTAL_LIMIT, () -> recordPhotoService.attach(owner.getId(), vehicle.getPublicId(),
                PhotoTarget.EXPENSE, another.getPublicId(), FIRST));

        String replaced = upload(SECOND);
        assertThat(replaced).isNotEqualTo(photo);

        Vehicle second = vehicleRepository.save(new Vehicle(owner, "34나5678", "기아", "K5", 2021));
        assertCode(ErrorCode.PHOTO_TOTAL_LIMIT,
                () -> vehiclePhotoService.replace(owner.getId(), second.getPublicId(), FIRST));
        assertThat(vehiclePhotoRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("차량을 지우거나 탈퇴하면 사진도 함께 지워진다")
    void cascades() {
        upload(FIRST);
        vehicleRemovalService.delete(owner.getId(), vehicle.getPublicId());
        assertThat(vehiclePhotoRepository.count()).isZero();

        vehicle = vehicleRepository.save(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
        upload(FIRST);
        accountWithdrawalService.withdraw(owner.getId(), new WithdrawRequest("secret"));
        assertThat(vehiclePhotoRepository.count()).isZero();
        assertThat(userRepository.count()).isZero();
    }

    @Test
    @DisplayName("동시에 여러 번 올려도 오류 없이 한 장만 남고 차량이 그 사진을 가리킨다")
    void concurrentUploads() {
        List<CompletableFuture<String>> uploads = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            byte[] content = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, (byte) i};
            uploads.add(CompletableFuture.supplyAsync(() -> upload(content)));
        }
        List<String> ids = uploads.stream().map(CompletableFuture::join).toList();

        assertThat(vehiclePhotoRepository.count()).isEqualTo(1);
        assertThat(ids).contains(savedPhotoId());
        assertThat(content(savedPhotoId())).hasSize(5);
    }

    private String upload(byte[] content) {
        return vehiclePhotoService.replace(owner.getId(), vehicle.getPublicId(), content).photoId();
    }

    private byte[] content(String photoId) {
        return vehiclePhotoService.findContent(owner.getId(), vehicle.getPublicId(), photoId);
    }

    private String savedPhotoId() {
        return vehicleRepository.findByPublicId(vehicle.getPublicId()).orElseThrow().getPhotoId();
    }

    private static void assertCode(ErrorCode code, org.assertj.core.api.ThrowableAssert.ThrowingCallable call) {
        assertThatThrownBy(call).isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(code);
    }
}
