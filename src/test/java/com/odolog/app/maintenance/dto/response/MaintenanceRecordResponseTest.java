package com.odolog.app.maintenance.dto.response;

import com.odolog.app.maintenance.domain.CustomServiceType;
import com.odolog.app.maintenance.domain.MaintenanceRecord;
import com.odolog.app.maintenance.domain.ServiceType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;

/** 만든 종류가 있으면 그 공개 id·이름, 없으면 둘 다 null */
class MaintenanceRecordResponseTest {

    @Test
    @DisplayName("만든 종류를 가리키는 기록은 종류 공개 id·이름을 싣고 종류는 기타, 아니면 둘 다 null")
    void customTypeFields() {
        CustomServiceType dashcam = new CustomServiceType(null, "블랙박스 점검", null, 12);
        MaintenanceRecord custom = new MaintenanceRecord(null, ServiceType.TIRE, dashcam, "메모", 1000, "KRW", 30000,
                LocalDate.of(2026, 3, 1));

        MaintenanceRecordResponse withType = MaintenanceRecordResponse.from(custom);
        assertThat(withType.type()).isEqualTo(ServiceType.OTHER);
        assertThat(withType.customTypeId()).isEqualTo(dashcam.getPublicId());
        assertThat(withType.customTypeName()).isEqualTo("블랙박스 점검");
        assertThat(withType.cost()).isEqualTo(1000);

        MaintenanceRecord plain = new MaintenanceRecord(null, ServiceType.TIRE, null, null, "KRW", null,
                LocalDate.of(2026, 3, 1));
        MaintenanceRecordResponse without = MaintenanceRecordResponse.from(plain);
        assertThat(without.type()).isEqualTo(ServiceType.TIRE);
        assertThat(without.customTypeId()).isNull();
        assertThat(without.customTypeName()).isNull();
        assertThat(without.serviceOdometer()).isNull();
        assertThat(without.cost()).isNull();
    }
}
