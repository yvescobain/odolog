package com.odolog.app.common.dto;

import com.odolog.app.common.exception.ErrorCode;
import com.odolog.app.common.exception.type.InvalidRequestException;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** 정렬 화이트리스트와 동점 보조 키 */
class SortGuardTest {

    private static final Set<String> ALLOWED = Set.of("serviceDate", "cost", "id");

    @Test
    @DisplayName("목록 밖 속성은 400 INVALID_SORT — 연관을 타고 들어가는 정렬도")
    void rejectsUnknown() {
        for (String property : new String[] {"owner.password", "password", "vehicle.owner.email"}) {
            assertThatThrownBy(() -> SortGuard.allowOnly(PageRequest.of(0, 10, Sort.by(property)), ALLOWED))
                    .isInstanceOfSatisfying(InvalidRequestException.class, e -> {
                        assertThat(e.getCode()).isEqualTo(ErrorCode.INVALID_SORT);
                        assertThat(e.getField()).isEqualTo("sort");
                    });
        }
        // 허용된 것 뒤에 섞여도 거절
        assertThatThrownBy(() -> SortGuard.allowOnly(
                PageRequest.of(0, 10, Sort.by("cost").and(Sort.by("owner.password"))), ALLOWED))
                .isInstanceOf(InvalidRequestException.class);
    }

    @Test
    @DisplayName("정렬이 없으면 그대로, id 가 이미 있으면 덧붙이지 않는다")
    void keepsUnsortedAndExplicitId() {
        Pageable unsorted = PageRequest.of(2, 20);
        assertThat(SortGuard.allowOnly(unsorted, ALLOWED)).isSameAs(unsorted);

        Pageable withId = PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "id").and(Sort.by("cost")));
        assertThat(SortGuard.allowOnly(withId, ALLOWED)).isSameAs(withId);
    }

    @Test
    @DisplayName("통과하면 마지막 기준과 같은 방향의 id 를 덧붙이고 쪽·크기는 그대로")
    void appendsIdInLastDirection() {
        Pageable result = SortGuard.allowOnly(PageRequest.of(3, 15,
                Sort.by(Sort.Direction.ASC, "cost").and(Sort.by(Sort.Direction.DESC, "serviceDate"))), ALLOWED);

        assertThat(result.getPageNumber()).isEqualTo(3);
        assertThat(result.getPageSize()).isEqualTo(15);
        assertThat(result.getSort().toList()).extracting(Sort.Order::getProperty)
                .containsExactly("cost", "serviceDate", "id");
        assertThat(result.getSort().getOrderFor("id").getDirection()).isEqualTo(Sort.Direction.DESC);

        Pageable ascending = SortGuard.allowOnly(PageRequest.of(0, 10, Sort.by(Sort.Direction.ASC, "cost")), ALLOWED);
        assertThat(ascending.getSort().getOrderFor("id").getDirection()).isEqualTo(Sort.Direction.ASC);
    }
}
