package com.odolog.app;

import com.odolog.app.fuel.domain.Energy;
import com.odolog.app.user.domain.Language;
import com.odolog.app.user.domain.SocialProvider;
import com.odolog.app.user.domain.UnitSystem;
import com.odolog.app.vehicle.domain.BodyType;
import com.odolog.app.vehicle.domain.FuelType;
import com.odolog.app.vehicle.domain.Powertrain;
import com.odolog.app.vehicle.domain.VehicleColor;
import jakarta.persistence.AttributeConverter;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** enum 을 이름 그대로 varchar 에. 값마다 왕복, null 은 null, 모르는 이름은 실패(500 — 조용히 바꾸지 않음) */
class EnumConvertersTest {

    private record Case<E extends Enum<E>>(AttributeConverter<E, String> converter, E[] values) {
    }

    @Test
    @DisplayName("여덟 변환기 모두 값마다 이름으로 왕복하고, null 은 null 이며, 모르는 이름은 받지 않는다")
    void roundTrip() {
        List<Case<?>> cases = List.of(
                new Case<>(new Energy.Converter(), Energy.values()),
                new Case<>(new Language.Converter(), Language.values()),
                new Case<>(new UnitSystem.Converter(), UnitSystem.values()),
                new Case<>(new FuelType.Converter(), FuelType.values()),
                new Case<>(new BodyType.Converter(), BodyType.values()),
                new Case<>(new Powertrain.Converter(), Powertrain.values()),
                new Case<>(new VehicleColor.Converter(), VehicleColor.values()),
                new Case<>(new SocialProvider.Converter(), SocialProvider.values()));

        for (Case<?> c : cases) {
            check(c);
        }
    }

    private <E extends Enum<E>> void check(Case<E> c) {
        for (E value : c.values()) {
            String column = c.converter().convertToDatabaseColumn(value);
            assertThat(column).isEqualTo(value.name());
            assertThat(c.converter().convertToEntityAttribute(column)).isSameAs(value);
        }
        assertThat(c.converter().convertToDatabaseColumn(null)).isNull();
        assertThat(c.converter().convertToEntityAttribute(null)).isNull();
        assertThatThrownBy(() -> c.converter().convertToEntityAttribute("NOPE"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
