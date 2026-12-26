package com.odolog.app.photo;

import com.odolog.app.common.auth.LoginUser;
import com.odolog.app.vehicle.dto.response.VehicleResponse;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.WebRequest;

/** 내 차 사진. 올리기·지우기의 답은 고친 차량이라 화면이 다시 묻지 않음 */
@RestController
@RequestMapping("/api/vehicles/{vehicleId}/vehicle-photo")
public class VehiclePhotoController {

    private final VehiclePhotoService vehiclePhotoService;

    public VehiclePhotoController(VehiclePhotoService vehiclePhotoService) {
        this.vehiclePhotoService = vehiclePhotoService;
    }

    /** 본문은 JPEG 바이트 그대로. 이미 있으면 바꿈 */
    @PostMapping(consumes = MediaType.IMAGE_JPEG_VALUE)
    public ResponseEntity<VehicleResponse> replace(@PathVariable String vehicleId, @RequestBody byte[] content,
                                                   @LoginUser Long requesterId) {
        return ResponseEntity.ok(vehiclePhotoService.replace(requesterId, vehicleId, content));
    }

    @GetMapping("/{photoId}")
    public ResponseEntity<byte[]> content(@PathVariable String vehicleId, @PathVariable String photoId,
                                          @LoginUser Long requesterId, WebRequest webRequest) {
        return PhotoContentResponse.of(photoId, vehiclePhotoService.findContent(requesterId, vehicleId, photoId),
                webRequest);
    }

    @DeleteMapping
    public ResponseEntity<VehicleResponse> delete(@PathVariable String vehicleId, @LoginUser Long requesterId) {
        return ResponseEntity.ok(vehiclePhotoService.delete(requesterId, vehicleId));
    }
}
