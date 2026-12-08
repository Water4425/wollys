package org.Water4425.common;

import java.util.HashMap;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** Which version of the game the server has (no login needed: the page checks it every minute). */
@RestController
public class VersionController {
    private final BuildInfo buildInfo;

    public VersionController(BuildInfo buildInfo) {
        this.buildInfo = buildInfo;
    }

    @GetMapping("/api/auth/version")
    public ResponseEntity<Map<String, Object>> version() {
        Map<String, Object> body = new HashMap<>();
        body.put("build", buildInfo.build()); // may be null in development
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
