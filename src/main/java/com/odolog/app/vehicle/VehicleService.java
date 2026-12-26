package com.odolog.app.vehicle;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.ConflictException;
import com.odolog.app.common.exception.type.ForbiddenAccessException;
import com.odolog.app.common.exception.type.InvalidRequestException;
import com.odolog.app.common.exception.type.ResourceNotFoundException;
import com.odolog.app.common.validation.InputText;
import com.odolog.app.user.UserRepository;
import com.odolog.app.user.domain.User;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Powertrain;
import com.odolog.app.vehicle.domain.Vehicle;
import com.odolog.app.vehicle.dto.request.UpdateOdometerRequest;
import com.odolog.app.vehicle.dto.request.VehicleRegisterRequest;
import com.odolog.app.vehicle.dto.request.VehicleUpdateRequest;
import org.hibernate.Hibernate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@Transactional(readOnly = true)
public class VehicleService {

    private final VehicleRepository vehicleRepository;
    private final VehicleMemberRepository vehicleMemberRepository;
    private final UserRepository userRepository;

    public VehicleService(VehicleRepository vehicleRepository, VehicleMemberRepository vehicleMemberRepository,
                          UserRepository userRepository) {
        this.vehicleRepository = vehicleRepository;
        this.vehicleMemberRepository = vehicleMemberRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public Vehicle register(Long ownerId, VehicleRegisterRequest request) {
        String plateNumber = InputText.plateNumber(request.plateNumber(), "plateNumber");
        if (vehicleRepository.existsByOwnerIdAndPlateNumber(ownerId, plateNumber)) {
            throw new ConflictException(ErrorCode.PLATE_DUPLICATE, "이미 등록하신 차량 번호입니다: " + plateNumber);
        }

        User owner = userRepository.findById(ownerId)
                .orElseThrow(() -> new IllegalStateException("존재하지 않는 사용자입니다: " + ownerId));

        Vehicle vehicle = new Vehicle(owner, plateNumber,
                InputText.required(request.manufacturer(), "manufacturer"),
                InputText.required(request.modelName(), "modelName"), request.modelYear());
        // 0 에서 시작하므로 감소 검사에 걸리지 않음
        vehicle.updateOdometer(request.odometer());
        vehicle.changeColor(request.color());
        if (request.customColor() != null) {
            vehicle.changeCustomColor(request.customColor());
        }
        if (request.powertrain() != null) {
            vehicle.changePowertrain(request.powertrain());
        }
        changeFuelType(vehicle, request.fuelType());
        vehicle.changeBodyType(request.bodyType());

        return vehicleRepository.save(vehicle);
    }

    @Transactional
    public Vehicle update(Long requesterId, String vehicleId, VehicleUpdateRequest request) {
        // 잠금. 기록 쓰기·차량 삭제와 한 줄로 세움. 겹치면 409 대신 앞선 결과(삭제면 404)를 보고 진행
        Vehicle vehicle = findOwnedVehicleForUpdate(requesterId, vehicleId);

        // 번호판 중복 확인. 자기 자신은 IdNot 으로 제외
        String plateNumber = InputText.plateNumber(request.plateNumber(), "plateNumber");
        if (plateNumber != null && !plateNumber.equals(vehicle.getPlateNumber())) {
            // 같은 번호판인지는 DB 가 판단. 자바 비교는 전각 숫자·악센트에서 DB 와 갈려 자기 자신과 409
            if (vehicleRepository.existsByOwnerIdAndPlateNumberAndIdNot(requesterId, plateNumber, vehicle.getId())) {
                throw new ConflictException(ErrorCode.PLATE_DUPLICATE, "이미 등록하신 차량 번호입니다: " + plateNumber);
            }
            vehicle.changePlateNumber(plateNumber);
        }
        if (request.manufacturer() != null) {
            vehicle.changeManufacturer(InputText.required(request.manufacturer(), "manufacturer"));
        }
        if (request.modelName() != null) {
            vehicle.changeModelName(InputText.required(request.modelName(), "modelName"));
        }
        if (request.modelYear() != null) {
            vehicle.changeModelYear(request.modelYear());
        }
        if (request.clearsColor()) {
            vehicle.changeColor(null);
        } else if (request.customColor() != null) {
            vehicle.changeCustomColor(request.customColor());
        } else if (request.color() != null) {
            vehicle.changeColor(request.color());
        }
        if (request.powertrain() != null) {
            vehicle.changePowertrain(request.powertrain());
        }
        // 동력 다음에. 전기차 여부를 바뀐 동력으로 판단
        if (request.clearsFuelType()) {
            vehicle.changeFuelType(null);
        } else {
            changeFuelType(vehicle, request.fuelType());
        }

        if (request.clearsBodyType()) {
            vehicle.changeBodyType(null);
        } else if (request.bodyType() != null) {
            vehicle.changeBodyType(request.bodyType());
        }

        // save() 불필요. dirty checking
        return vehicle;
    }

    /** null 이면 유지. 전기차에는 유종이 없음 */
    private static void changeFuelType(Vehicle vehicle, FuelType fuelType) {
        if (fuelType == null) {
            return;
        }
        if (vehicle.getPowertrain() == Powertrain.ELECTRIC) {
            throw new InvalidRequestException(ErrorCode.VALIDATION_FAILED,
                    "전기차에는 유종을 적지 않습니다.", "fuelType");
        }
        vehicle.changeFuelType(fuelType);
    }

    @Transactional
    public Vehicle updateOdometer(Long requesterId, String vehicleId, UpdateOdometerRequest request) {
        // 잠금. 주유가 그 사이 올린 값을 보고 판정(감소면 409. 현재 값은 화면이 차량을 다시 읽어 보여 줌)
        // 올리기는 공유받은 사람도. 줄이는 정정은 주인만
        Vehicle vehicle = request.forced()
                ? findOwnedVehicleForUpdate(requesterId, vehicleId)
                : findAccessibleVehicleForUpdate(requesterId, vehicleId);

        // 기본은 감소 금지. force 일 때만 정정
        if (request.forced()) {
            vehicle.correctOdometer(request.odometer());
        } else {
            vehicle.updateOdometer(request.odometer());
        }

        return vehicle;
    }

    /** 소유 차량 전부, 행 잠금. 회원 탈퇴 전용(페이지를 나눌 수 없음) */
    @Transactional
    public List<Vehicle> findAllOwnedByForUpdate(Long ownerId) {
        return vehicleRepository.findLockedByOwnerId(ownerId);
    }

    /** 차량만 삭제. 자식 기록은 VehicleRemovalService 가 먼저 지움 */
    @Transactional
    public void remove(List<Vehicle> vehicles) {
        vehicleRepository.deleteAll(vehicles);
    }

    /**
     * 주인만의 일(차량 정보·주기·삭제·공유). 공유받은 사람은 403, 그 밖의 사람은 없는 차량과 같은 404·같은 문구
     * 403 은 존재를 드러내므로 이미 차를 볼 수 있는 사람에게만
     */
    public Vehicle findOwnedVehicle(Long requesterId, String vehicleId) {
        // 공개 id 로 조회. 예전 숫자 주소는 없는 차량
        return owned(requesterId, vehicleId, vehicleRepository.findByPublicId(vehicleId));
    }

    /**
     * 위와 같고 행을 잠금. 차량 수정·주기·삭제·공유 관리
     * 트랜잭션의 첫 조회여야 함. 대기 뒤에 앞선 쓰기의 결과가 보이게(REPEATABLE READ 스냅숏)
     */
    @Transactional
    public Vehicle findOwnedVehicleForUpdate(Long requesterId, String vehicleId) {
        return owned(requesterId, vehicleId, vehicleRepository.findLockedByPublicId(vehicleId));
    }

    /** 주인과 공유받은 사람. 기록 읽기·쓰기. 그 밖의 사람은 404 */
    public Vehicle findAccessibleVehicle(Long requesterId, String vehicleId) {
        return accessible(requesterId, vehicleId, vehicleRepository.findByPublicId(vehicleId));
    }

    /** 위와 같고 행을 잠금. 기록 등록·수정·삭제, 주행거리 올리기. 첫 조회여야 함 */
    @Transactional
    public Vehicle findAccessibleVehicleForUpdate(Long requesterId, String vehicleId) {
        return accessible(requesterId, vehicleId, vehicleRepository.findLockedByPublicId(vehicleId));
    }

    private Vehicle owned(Long requesterId, String vehicleId, Optional<Vehicle> found) {
        Vehicle vehicle = accessible(requesterId, vehicleId, found);

        if (!vehicle.getOwner().getId().equals(requesterId)) {
            throw new ForbiddenAccessException(ErrorCode.FORBIDDEN, "차량 주인만 할 수 있습니다: " + vehicleId);
        }

        return vehicle;
    }

    private Vehicle accessible(Long requesterId, String vehicleId, Optional<Vehicle> found) {
        Vehicle vehicle = found.orElseThrow(() -> notFound(vehicleId));

        if (!vehicle.getOwner().getId().equals(requesterId)
                && !vehicleMemberRepository.existsByVehicleIdAndUserId(vehicle.getId(), requesterId)) {
            throw notFound(vehicleId);
        }
        // 응답의 역할·통화가 트랜잭션 밖에서 주인을 읽음(open-in-view 꺼짐)
        Hibernate.initialize(vehicle.getOwner());

        return vehicle;
    }

    private ResourceNotFoundException notFound(String vehicleId) {
        return new ResourceNotFoundException(ErrorCode.VEHICLE_NOT_FOUND, "존재하지 않는 차량입니다: " + vehicleId);
    }
}
