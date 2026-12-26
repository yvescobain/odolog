package com.odolog.app;

import com.odolog.app.common.auth.LoginUser;
import com.odolog.app.common.auth.SessionConst;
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
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import java.util.Arrays;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

/**
 * 모든 API 의 문단속을 한 번에. 기능별 테스트는 새 API 에 로그인·소유 확인을 빠뜨린 것을 모름
 * 여기 목록에 없는 API 가 생기면 실패하므로, 더할 때 어느 쪽인지 정하게 됨
 * 이 클래스에 @Transactional 금지. 서비스 설정이 무시됨
 */
@SpringBootTest
class ApiAccessTest {

    /** 로그인 없이 부르는 것 전부. 늘리기 전에 정말 열어도 되는지 볼 것 */
    private static final Set<String> PUBLIC = Set.of(
            "GET /api/health",
            "POST /api/users",
            "POST /api/users/signup-verification",
            "POST /api/users/login",
            "POST /api/users/logout",
            "POST /api/users/password-reset",
            "PATCH /api/users/password-reset",
            "POST /api/users/email-change/confirm",
            "POST /api/reminders/unsubscribe",
            // 외부 로그인. callback 은 state 쿠키, signup 은 세션에 둔 그쪽의 답, app/login 은 교환권이 문지기
            "GET /api/auth/{provider}",
            "GET /api/auth/{provider}/start",
            "GET /api/auth/{provider}/callback",
            "POST /api/auth/{provider}/signup",
            "POST /api/auth/{provider}/app/login");

    private static final String NO_BODY = "";

    /** 차량 아래의 API 전부와 검증을 통과하는 본문. 본문이 틀리면 소유 확인 전에 400 */
    private static final Map<String, String> VEHICLE_APIS = Map.ofEntries(
            Map.entry("GET /api/vehicles/{vehicleId}", NO_BODY),
            Map.entry("PATCH /api/vehicles/{vehicleId}", "{\"modelYear\":2020}"),
            Map.entry("DELETE /api/vehicles/{vehicleId}", NO_BODY),
            Map.entry("PATCH /api/vehicles/{vehicleId}/odometer", "{\"odometer\":2000}"),
            Map.entry("GET /api/vehicles/{vehicleId}/reports/annual", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/fuel-records", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/fuel-records/summary", NO_BODY),
            Map.entry("POST /api/vehicles/{vehicleId}/fuel-records", "{\"fueledAt\":\"2026-01-01\",\"odometer\":2000}"),
            Map.entry("PATCH /api/vehicles/{vehicleId}/fuel-records/{recordId}", "{\"odometer\":2000}"),
            Map.entry("DELETE /api/vehicles/{vehicleId}/fuel-records/{recordId}", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/expenses", NO_BODY),
            Map.entry("POST /api/vehicles/{vehicleId}/expenses",
                    "{\"category\":\"WASH\",\"amount\":1000,\"expenseDate\":\"2026-01-01\"}"),
            Map.entry("PATCH /api/vehicles/{vehicleId}/expenses/{expenseId}", "{\"amount\":2000}"),
            Map.entry("DELETE /api/vehicles/{vehicleId}/expenses/{expenseId}", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/renewals", NO_BODY),
            Map.entry("POST /api/vehicles/{vehicleId}/renewals", "{\"kind\":\"TAX\",\"dueDate\":\"2027-01-01\"}"),
            Map.entry("PATCH /api/vehicles/{vehicleId}/renewals/{renewalId}",
                    "{\"kind\":\"TAX\",\"dueDate\":\"2027-01-01\"}"),
            Map.entry("POST /api/vehicles/{vehicleId}/renewals/{renewalId}/complete", NO_BODY),
            Map.entry("DELETE /api/vehicles/{vehicleId}/renewals/{renewalId}", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/maintenance-records", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/maintenance-records/service-types", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/maintenance-records/next-services", NO_BODY),
            Map.entry("POST /api/vehicles/{vehicleId}/maintenance-records",
                    "{\"type\":\"ENGINE_OIL\",\"serviceDate\":\"2026-01-01\"}"),
            Map.entry("PATCH /api/vehicles/{vehicleId}/maintenance-records/{recordId}", "{\"cost\":1000}"),
            Map.entry("DELETE /api/vehicles/{vehicleId}/maintenance-records/{recordId}", NO_BODY),
            Map.entry("PATCH /api/vehicles/{vehicleId}/maintenance-records/intervals/{type}", "{\"intervalKm\":5000}"),
            Map.entry("GET /api/vehicles/{vehicleId}/photos", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/photos/{photoId}", NO_BODY),
            Map.entry("DELETE /api/vehicles/{vehicleId}/photos/{photoId}", NO_BODY),
            Map.entry("POST /api/vehicles/{vehicleId}/{target}/{recordId}/photos", "jpeg"),
            Map.entry("POST /api/vehicles/{vehicleId}/vehicle-photo", "jpeg"),
            Map.entry("GET /api/vehicles/{vehicleId}/vehicle-photo/{photoId}", NO_BODY),
            Map.entry("DELETE /api/vehicles/{vehicleId}/vehicle-photo", NO_BODY),
            Map.entry("GET /api/vehicles/{vehicleId}/shares", NO_BODY),
            Map.entry("POST /api/vehicles/{vehicleId}/shares/invitations", "{\"email\":\"x@odolog.com\"}"),
            Map.entry("DELETE /api/vehicles/{vehicleId}/shares/invitations/{invitationId}", NO_BODY),
            Map.entry("DELETE /api/vehicles/{vehicleId}/shares/members/{memberId}", NO_BODY),
            Map.entry("DELETE /api/vehicles/{vehicleId}/shares/me", NO_BODY));

    /** 공유받은 사람도 못 하는 것 */
    private static final Set<String> OWNER_ONLY = Set.of(
            "PATCH /api/vehicles/{vehicleId}",
            "DELETE /api/vehicles/{vehicleId}",
            "PATCH /api/vehicles/{vehicleId}/maintenance-records/intervals/{type}",
            "POST /api/vehicles/{vehicleId}/vehicle-photo",
            "DELETE /api/vehicles/{vehicleId}/vehicle-photo",
            "GET /api/vehicles/{vehicleId}/shares",
            "POST /api/vehicles/{vehicleId}/shares/invitations",
            "DELETE /api/vehicles/{vehicleId}/shares/invitations/{invitationId}",
            "DELETE /api/vehicles/{vehicleId}/shares/members/{memberId}");

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private VehicleRepository vehicleRepository;

    @Autowired
    private VehicleMemberRepository memberRepository;

    // 필터 없이. 세션을 직접 넣고 CSRF 는 CsrfTokenFilterTest 가 봄
    private MockMvc mockMvc;
    private User member;
    private User stranger;
    private Vehicle vehicle;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).build();
        User owner = userRepository.save(new User("owner@odolog.com", "hash", "주인"));
        member = userRepository.save(new User("friend@odolog.com", "hash", "친구"));
        stranger = userRepository.save(new User("stranger@odolog.com", "hash", "남"));
        vehicle = vehicleRepository.save(new Vehicle(owner, "12가3456", "현대", "아반떼", 2023));
        memberRepository.save(new VehicleMember(vehicle, member));
    }

    @AfterEach
    void tearDown() {
        memberRepository.deleteAll();
        vehicleRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    @DisplayName("정해 둔 것 말고는 모든 API 가 로그인한 사용자를 받는다")
    void everyApiRequiresLogin() {
        Set<String> withoutLogin = new TreeSet<>();
        apis().forEach((api, handler) -> {
            boolean takesLoginUser = Arrays.stream(handler.getMethodParameters())
                    .anyMatch(parameter -> parameter.hasParameterAnnotation(LoginUser.class));
            if (!takesLoginUser) {
                withoutLogin.add(api);
            }
        });

        assertThat(withoutLogin).containsExactlyInAnyOrderElementsOf(PUBLIC);
    }

    @Test
    @DisplayName("차량 아래의 모든 API 가 위 목록에 있다 — 새로 만들면 여기에도 더할 것")
    void everyVehicleApiIsListed() {
        assertThat(apis().keySet().stream().filter(api -> api.contains("/api/vehicles/{")))
                .containsExactlyInAnyOrderElementsOf(VEHICLE_APIS.keySet());
    }

    @Test
    @DisplayName("차량 아래의 모든 API: 로그인하지 않으면 401, 남이면 차량이 없다는 404")
    void strangersAreStoppedAtTheVehicle() throws Exception {
        for (Map.Entry<String, String> api : VEHICLE_APIS.entrySet()) {
            assertThat(call(api.getKey(), api.getValue(), null).getStatus()).as(api.getKey()).isEqualTo(401);

            MockHttpServletResponse response = call(api.getKey(), api.getValue(), stranger);
            assertThat(response.getStatus()).as(api.getKey()).isEqualTo(404);
            // 기록이 없다는 404 면 차량 확인을 지나친 것
            assertThat(response.getContentAsString()).as(api.getKey()).contains("\"VEHICLE_NOT_FOUND\"");
        }
        assertThat(vehicleRepository.count()).isEqualTo(1);
    }

    @Test
    @DisplayName("주인만의 API 는 공유받은 사람에게 403")
    void ownerOnly() throws Exception {
        for (String api : OWNER_ONLY) {
            assertThat(call(api, VEHICLE_APIS.get(api), member).getStatus()).as(api).isEqualTo(403);
        }
        assertThat(vehicleRepository.count()).isEqualTo(1);
    }

    /** "GET /api/…" → 처리하는 메서드. 우리 컨트롤러만, 경로 변수의 정규식은 뺌 */
    private Map<String, HandlerMethod> apis() {
        Map<String, HandlerMethod> found = new TreeMap<>();
        context.getBean("requestMappingHandlerMapping", RequestMappingHandlerMapping.class)
                .getHandlerMethods()
                .forEach((mapping, handler) -> {
                    if (!handler.getBeanType().getName().startsWith("com.odolog.app")) {
                        return;
                    }
                    for (var method : mapping.getMethodsCondition().getMethods()) {
                        for (String pattern : mapping.getPatternValues()) {
                            found.put(method + " " + pattern.replaceAll("\\{(\\w+):[^}]*}", "{$1}"), handler);
                        }
                    }
                });
        return found;
    }

    private MockHttpServletResponse call(String api, String body, User user) throws Exception {
        String[] parts = api.split(" ");
        String path = parts[1].replace("{vehicleId}", vehicle.getPublicId())
                .replace("{target}", "fuel-records")
                .replace("{type}", "ENGINE_OIL")
                .replaceAll("\\{\\w+}", "nosuchrecord");
        MockHttpServletRequestBuilder builder = request(HttpMethod.valueOf(parts[0]), path);
        if (path.endsWith("/annual")) {
            builder.param("year", "2025");
        }
        if (body.equals("jpeg")) {
            builder.contentType(MediaType.IMAGE_JPEG).content(new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 0});
        } else if (!body.isEmpty()) {
            builder.contentType(MediaType.APPLICATION_JSON).content(body);
        }
        if (user != null) {
            MockHttpSession session = new MockHttpSession();
            session.setAttribute(SessionConst.LOGIN_USER_ID, user.getId());
            builder.session(session);
        }
        return mockMvc.perform(builder).andReturn().getResponse();
    }
}
