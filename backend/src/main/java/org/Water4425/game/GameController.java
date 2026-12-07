package org.Water4425.game;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.Water4425.auth.AuthInterceptor;
import org.Water4425.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

@RestController
@RequestMapping("/api/game")
public class GameController {
    static final int MAX_SAVE_CHARS = 512 * 1024;

    private final GameSaveRepository saves;
    private final ObjectMapper mapper;

    public GameController(GameSaveRepository saves, ObjectMapper mapper) {
        this.saves = saves;
        this.mapper = mapper;
    }

    @GetMapping(value = "/save", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> load(HttpServletRequest http) {
        long userId = AuthInterceptor.requireUserId(http);
        return saves.findById(userId)
                .map(s -> ResponseEntity.ok(s.getData()))
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @Transactional
    @PutMapping(value = "/save", consumes = MediaType.APPLICATION_JSON_VALUE)
    public Map<String, Object> store(@RequestBody String body, HttpServletRequest http) {
        long userId = AuthInterceptor.requireUserId(http);
        if (body.length() > MAX_SAVE_CHARS) throw new ApiException(HttpStatus.PAYLOAD_TOO_LARGE, "SAVE_TOO_LARGE");
        JsonNode node;
        try {
            node = mapper.readTree(body);
        } catch (RuntimeException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SAVE");
        }
        if (node == null || !node.isObject()) throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_SAVE");
        GameSave save = saves.findById(userId).orElse(null);
        if (save == null) saves.save(new GameSave(userId, body));
        else save.update(body);
        return Map.of("ok", true);
    }

    @Transactional
    @DeleteMapping("/save")
    public Map<String, Object> reset(HttpServletRequest http) {
        saves.deleteById(AuthInterceptor.requireUserId(http));
        return Map.of("ok", true);
    }
}
