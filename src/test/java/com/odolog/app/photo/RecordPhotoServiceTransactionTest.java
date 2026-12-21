package com.odolog.app.photo;

import com.odolog.app.common.exception.type.ApiException;
import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.expense.ExpenseRepository;
import com.odolog.app.expense.ExpenseService;
import com.odolog.app.expense.domain.Expense;
import com.odolog.app.expense.domain.ExpenseCategory;
import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.garage.VehicleRemovalService;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.MaintenanceRecordService;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import com.odolog.app.photo.domain.PhotoTarget;
import com.odolog.app.photo.domain.RecordPhoto;
import com.odolog.app.common.validation.InputLimits;
import com.odolog.app.photo.dto.response.RecordPhotoResponse;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.VehicleRepository;
import com.odolog.app.vehicle.domain.Vehicle;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * 영수증 사진. 실제 DB 로 — 연쇄 삭제(ON DELETE CASCADE)와 CHECK 는 DB 만 지킴
 * 이 클래스에 @Transactional 금지. 기록 삭제가 실제로 커밋돼야 연쇄 삭제가 보임
 */
@SpringBootTest
class RecordPhotoServiceTransactionTest {

    private static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 1, 2, 3, (byte) 0xFF, (byte) 0xD9};

    @Autowired
    private RecordPhotoService recordPhotoService;

    @Autowired
    private RecordPhotoRepository recordPhotoRepository;

    @Autowired
    private MaintenanceRecordService maintenanceRecordService;

    @Autowired
    private ExpenseService expenseService;

    @Autowired
    private VehicleRemovalService vehicleRemovalService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private MaintenanceRecordRepository maintenanceRecordRepository;

    @Autowired
    private ServiceIntervalRepository serviceIntervalRepository;

    @Autowired
    private FuelRecordRepository fuelRecordRepository;

    @Autowired
    private ExpenseRepository expenseRepository;

    private User owner;
    private Vehicle vehicle;
    private MaintenanceRecord maintenance;
    private FuelRecord fuel;
    private Expense expense;

    @BeforeEach
    void setUp() {
        owner = userRepository.save(new User("photo@odolog.com", "encoded-pw", "사진"));
        vehicle = vehicleRepository.save(new Vehicle(owner, "12가3456", "현대", "아반떼", 2020));
        maintenance = maintenanceRecordRepository.save(new MaintenanceRecord(vehicle, ServiceType.ENGINE_OIL, null,
                null, "KRW", null, LocalDate.of(2025, 1, 1)));
        fuel = fuelRecordRepository.save(new FuelRecord(vehicle, LocalDate.of(2025, 1, 2), 100,
                new BigDecimal("40.00"), 70000, "KRW", null));
        expense = expenseRepository.save(new Expense(vehicle, ExpenseCategory.TOLL, 3000, "KRW",
                LocalDate.of(2025, 1, 3), null));
    }

    @AfterEach
    void tearDown() {
        // 사진이 차량을 가리키므로 먼저
        recordPhotoRepository.deleteAllInBatch();
        expenseRepository.deleteAll();
        fuelRecordRepository.deleteAll();
        serviceIntervalRepository.deleteAll();
        maintenanceRecordRepository.deleteAll();
        vehicleRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("세 종류의 기록에 붙고, 차량 목록이 기록의 공개 id 를 함께 준다")
    void attachToEachKind() {
        RecordPhotoResponse onMaintenance = attach(PhotoTarget.MAINTENANCE, maintenance.getPublicId());
        RecordPhotoResponse onFuel = attach(PhotoTarget.FUEL, fuel.getPublicId());
        RecordPhotoResponse onExpense = attach(PhotoTarget.EXPENSE, expense.getPublicId());

        List<RecordPhotoResponse> listed = recordPhotoService.findByVehicle(owner.getId(), vehicle.getPublicId());

        assertThat(listed).containsExactly(onMaintenance, onFuel, onExpense);
        assertThat(listed).extracting(RecordPhotoResponse::recordId)
                .containsExactly(maintenance.getPublicId(), fuel.getPublicId(), expense.getPublicId());
        assertThat(recordPhotoService.findContent(owner.getId(), vehicle.getPublicId(), onFuel.id())).isEqualTo(JPEG);
    }

    @Test
    @DisplayName("기록 하나에 넷째 장은 409 PHOTO_LIMIT")
    void limitPerRecord() {
        for (int i = 0; i < 3; i++) {
            attach(PhotoTarget.EXPENSE, expense.getPublicId());
        }

        assertThatThrownBy(() -> attach(PhotoTarget.EXPENSE, expense.getPublicId()))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_LIMIT);
        // 다른 기록은 따로 셈
        attach(PhotoTarget.FUEL, fuel.getPublicId());
    }

    @Test
    @DisplayName("계정 전체가 500장이면 다음 장은 409 PHOTO_TOTAL_LIMIT")
    void limitPerUser() {
        // 기록당 상한은 서비스만 보므로 한 기록에 직접 채움
        List<RecordPhoto> photos = new ArrayList<>();
        for (int i = 0; i < InputLimits.MAX_PHOTOS_PER_USER; i++) {
            photos.add(RecordPhoto.of(expense, JPEG));
        }
        recordPhotoRepository.saveAll(photos);

        assertThatThrownBy(() -> attach(PhotoTarget.FUEL, fuel.getPublicId()))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_TOTAL_LIMIT);
        assertThat(recordPhotoRepository.count()).isEqualTo(InputLimits.MAX_PHOTOS_PER_USER);
    }

    @Test
    @DisplayName("JPEG 가 아니거나 2MB 를 넘으면 400")
    void rejectsInvalidContent() {
        byte[] png = {(byte) 0x89, 'P', 'N', 'G', 0, 0};
        assertThatThrownBy(() -> recordPhotoService.attach(owner.getId(), vehicle.getPublicId(), PhotoTarget.FUEL,
                fuel.getPublicId(), png))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_INVALID);

        byte[] huge = new byte[2 * 1024 * 1024 + 1];
        System.arraycopy(JPEG, 0, huge, 0, 3);
        assertThatThrownBy(() -> recordPhotoService.attach(owner.getId(), vehicle.getPublicId(), PhotoTarget.FUEL,
                fuel.getPublicId(), huge))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_TOO_LARGE);
        assertThat(recordPhotoRepository.count()).isZero();
    }

    @Test
    @DisplayName("남의 차량·다른 차량 경로로는 404 — 공개 id 를 알아도 못 본다")
    void otherOwnerCannotReach() {
        RecordPhotoResponse photo = attach(PhotoTarget.MAINTENANCE, maintenance.getPublicId());
        User stranger = userRepository.save(new User("stranger@odolog.com", "encoded-pw", "남"));
        Vehicle strangerVehicle = vehicleRepository.save(new Vehicle(stranger, "34나5678", "기아", "K5", 2021));

        assertThatThrownBy(() -> recordPhotoService.findContent(stranger.getId(), vehicle.getPublicId(), photo.id()))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.VEHICLE_NOT_FOUND);
        assertThatThrownBy(() -> recordPhotoService.findContent(stranger.getId(), strangerVehicle.getPublicId(),
                photo.id()))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_NOT_FOUND);
        assertThatThrownBy(() -> recordPhotoService.delete(stranger.getId(), strangerVehicle.getPublicId(), photo.id()))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_NOT_FOUND);
        // 남의 기록에 붙이기
        assertThatThrownBy(() -> recordPhotoService.attach(stranger.getId(), strangerVehicle.getPublicId(),
                PhotoTarget.MAINTENANCE, maintenance.getPublicId(), JPEG))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.MAINTENANCE_RECORD_NOT_FOUND);
        assertThat(recordPhotoRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("사진을 지우면 목록에서 빠지고 두 번째 삭제는 404")
    void deletePhoto() {
        RecordPhotoResponse photo = attach(PhotoTarget.FUEL, fuel.getPublicId());

        recordPhotoService.delete(owner.getId(), vehicle.getPublicId(), photo.id());

        assertThat(recordPhotoService.findByVehicle(owner.getId(), vehicle.getPublicId())).isEmpty();
        assertThatThrownBy(() -> recordPhotoService.delete(owner.getId(), vehicle.getPublicId(), photo.id()))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_NOT_FOUND);
    }

    @Test
    @DisplayName("기록을 지우면 그 기록의 사진만 함께 지워진다 — 기록 쪽 서비스는 사진을 모른다")
    void recordDeletionCascades() {
        attach(PhotoTarget.MAINTENANCE, maintenance.getPublicId());
        attach(PhotoTarget.EXPENSE, expense.getPublicId());

        maintenanceRecordService.delete(owner.getId(), vehicle.getPublicId(), maintenance.getPublicId());
        expenseService.delete(owner.getId(), vehicle.getPublicId(), expense.getPublicId());

        assertThat(recordPhotoRepository.count()).isZero();
    }

    @Test
    @DisplayName("사진이 붙은 차량도 지워진다 — 기록을 한 문장으로 지울 때 사진도 따라간다")
    void vehicleRemovalWithPhotos() {
        attach(PhotoTarget.MAINTENANCE, maintenance.getPublicId());
        attach(PhotoTarget.FUEL, fuel.getPublicId());
        attach(PhotoTarget.EXPENSE, expense.getPublicId());

        vehicleRemovalService.delete(owner.getId(), vehicle.getPublicId());

        assertThat(recordPhotoRepository.count()).isZero();
        assertThat(vehicleRepository.count()).isZero();
    }

    private RecordPhotoResponse attach(PhotoTarget target, String recordId) {
        return recordPhotoService.attach(owner.getId(), vehicle.getPublicId(), target, recordId, JPEG);
    }

    @Test
    @DisplayName("남의 주유·지출 기록에 붙이면 각자의 404 코드 — 다른 차 경로로 공개 id 를 알아도")
    void otherVehiclesFuelAndExpense() {
        User stranger = userRepository.save(new User("stranger2@odolog.com", "encoded-pw", "남"));
        Vehicle strangerVehicle = vehicleRepository.save(new Vehicle(stranger, "34나5678", "기아", "K5", 2021));

        assertThatThrownBy(() -> recordPhotoService.attach(stranger.getId(), strangerVehicle.getPublicId(),
                PhotoTarget.FUEL, fuel.getPublicId(), JPEG))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.FUEL_RECORD_NOT_FOUND);
        assertThatThrownBy(() -> recordPhotoService.attach(stranger.getId(), strangerVehicle.getPublicId(),
                PhotoTarget.EXPENSE, expense.getPublicId(), JPEG))
                .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.EXPENSE_NOT_FOUND);
        assertThat(recordPhotoRepository.count()).isZero();
    }

    @Test
    @DisplayName("JPEG 머리는 세 바이트가 모두 맞아야 하고, 머리만 있는 3바이트·빈 본문은 거절한다")
    void jpegHeaderBytes() {
        byte[][] invalid = {
                {},
                {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF},
                {(byte) 0x00, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0},
                {(byte) 0xFF, (byte) 0x00, (byte) 0xFF, (byte) 0xE0},
                {(byte) 0xFF, (byte) 0xD8, (byte) 0x00, (byte) 0xE0},
        };
        for (byte[] content : invalid) {
            assertThatThrownBy(() -> recordPhotoService.attach(owner.getId(), vehicle.getPublicId(), PhotoTarget.FUEL,
                    fuel.getPublicId(), content))
                    .as(java.util.Arrays.toString(content))
                    .extracting(e -> ((ApiException) e).getCode()).isEqualTo(ErrorCode.PHOTO_INVALID);
        }

        // 딱 2MB 는 받는다
        byte[] limit = new byte[InputLimits.MAX_PHOTO_BYTES];
        System.arraycopy(JPEG, 0, limit, 0, 4);
        recordPhotoService.attach(owner.getId(), vehicle.getPublicId(), PhotoTarget.FUEL, fuel.getPublicId(), limit);
        assertThat(recordPhotoRepository.count()).isEqualTo(1);
    }
}
