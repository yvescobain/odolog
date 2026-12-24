package com.odolog.app.summary;

import com.odolog.app.common.auth.LoginUser;
import com.odolog.app.summary.dto.response.AnnualReportResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** 차량 아래 주소지만 정비·주유·지출을 함께 읽어 summary 담당 */
@RestController
@RequestMapping("/api/vehicles/{vehicleId}/reports")
public class AnnualReportController {

    private final AnnualReportService annualReportService;

    public AnnualReportController(AnnualReportService annualReportService) {
        this.annualReportService = annualReportService;
    }

    /** 주인과 공유받은 사람만. 남의 차는 없는 차와 같은 404 */
    @GetMapping("/annual")
    public ResponseEntity<AnnualReportResponse> annual(
            @PathVariable String vehicleId, @RequestParam int year, @LoginUser Long requesterId) {
        return ResponseEntity.ok(annualReportService.report(requesterId, vehicleId, year));
    }
}
