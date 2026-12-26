package com.odolog.app.photo;

import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.context.request.WebRequest;

/**
 * 사진 내용 응답. 한 번 올린 사진은 바뀌지 않아 공개 id 가 곧 ETag
 * no-cache 라 볼 때마다 소유를 다시 묻고, 같으면 304 로 본문을 아낌
 */
final class PhotoContentResponse {

    private PhotoContentResponse() {
    }

    static ResponseEntity<byte[]> of(String photoId, byte[] content, WebRequest webRequest) {
        String etag = "\"" + photoId + "\"";
        if (webRequest.checkNotModified(etag)) {
            return null;
        }
        return ResponseEntity.ok()
                .contentType(MediaType.IMAGE_JPEG)
                .cacheControl(CacheControl.noCache().cachePrivate())
                .eTag(etag)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().build().toString())
                .body(content);
    }
}
