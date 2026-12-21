package com.odolog.app.garage;

import com.odolog.app.fuel.FuelRecordRepository;
import com.odolog.app.fuel.domain.FuelRecord;
import com.odolog.app.maintenance.MaintenanceRecordRepository;
import com.odolog.app.maintenance.ServiceIntervalRepository;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.NextService;
import com.odolog.app.maintenance.dto.response.NextServiceResponse;
import com.odolog.app.user.UserToday;
import com.odolog.app.vehicle.VehicleService;
import com.odolog.app.vehicle.domain.DrivingPace;
import com.odolog.app.vehicle.domain.Vehicle;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * 차량 상세의 다음 정비 시점. 예상 날짜에 주유 기록까지 필요해 maintenance 밖(조율 층)
 * 읽어서 합치기만 해서 리포지토리 주입. 계산은 홈 요약과 같은 NextService
 */
@Service
@Transactional(readOnly = true)
public class NextServiceQueryService {

    private final VehicleService vehicleService;
    private final MaintenanceRecordRepository maintenanceRecordRepository;
    private final ServiceIntervalRepository serviceIntervalRepository;
    private final FuelRecordRepository fuelRecordRepository;
    private final UserToday userToday;

    public NextServiceQueryService(VehicleService vehicleService,
                                   MaintenanceRecordRepository maintenanceRecordRepository,
                                   ServiceIntervalRepository serviceIntervalRepository,
                                   FuelRecordRepository fuelRecordRepository,
                                   UserToday userToday) {
        this.vehicleService = vehicleService;
        this.maintenanceRecordRepository = maintenanceRecordRepository;
        this.serviceIntervalRepository = serviceIntervalRepository;
        this.fuelRecordRepository = fuelRecordRepository;
        this.userToday = userToday;
    }

    /** 전체 종류의 다음 정비 시점. 이력 없는 종류 제외 */
    public List<NextServiceResponse> calculateAll(Long requesterId, String vehicleId) {
        Vehicle vehicle = vehicleService.findAccessibleVehicle(requesterId, vehicleId);
        LocalDate today = userToday.of(requesterId);

        List<MaintenanceRecord> records =
                maintenanceRecordRepository.findByVehicleIdOrderByServiceDateDescIdDesc(vehicle.getId());
        List<FuelRecord> fuels = fuelRecordRepository.findAllByVehicleIdOrderByOdometerAscIdAsc(vehicle.getId());
        DrivingPace pace = DrivingPace.of(readings(records, fuels), today).orElse(null);

        return NextService.of(records, serviceIntervalRepository.findByVehicleId(vehicle.getId()),
                        vehicle.getOdometer(), today, pace)
                .stream()
                .map(next -> NextServiceResponse.from(next, vehicle.getOdometer(), today))
                .toList();
    }

    /** 주행거리를 적은 정비와 모든 주유 */
    static List<DrivingPace.Reading> readings(List<MaintenanceRecord> records, List<FuelRecord> fuels) {
        List<DrivingPace.Reading> readings = new ArrayList<>(records.size() + fuels.size());
        for (MaintenanceRecord record : records) {
            if (record.getServiceOdometer() != null) {
                readings.add(new DrivingPace.Reading(record.getServiceDate(), record.getServiceOdometer()));
            }
        }
        for (FuelRecord fuel : fuels) {
            readings.add(new DrivingPace.Reading(fuel.getFueledAt(), fuel.getOdometer()));
        }
        return readings;
    }
}
