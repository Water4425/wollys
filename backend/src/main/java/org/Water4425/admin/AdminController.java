package org.Water4425.admin;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.Water4425.auth.User;
import org.Water4425.auth.UserRepository;
import org.Water4425.common.ApiException;
import org.Water4425.game.GameSave;
import org.Water4425.game.GameSaveRepository;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Only the Administrator gets here: AuthInterceptor checks that for every /api/admin/ request. */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final InviteService invites;
    private final UserRepository users;
    private final GameSaveRepository saves;

    public AdminController(InviteService invites, UserRepository users, GameSaveRepository saves) {
        this.invites = invites;
        this.users = users;
        this.saves = saves;
    }

    public record InviteView(long id, Instant createdAt, Instant expiresAt, Instant usedAt, String usedBy) {}

    public record UserRow(long id, String username, boolean admin, Instant createdAt, Instant lastSaved) {}

    @PostMapping("/invites")
    public InviteService.Created createInvite() {
        return invites.create();
    }

    @GetMapping("/invites")
    public List<InviteView> listInvites() {
        return invites.recent().stream()
                .map(i -> new InviteView(i.getId(), i.getCreatedAt(), i.getExpiresAt(), i.getUsedAt(), i.getUsedBy()))
                .toList();
    }

    @DeleteMapping("/invites/{id}")
    public Map<String, Object> revokeInvite(@PathVariable long id) {
        invites.revoke(id);
        return Map.of("ok", true);
    }

    @GetMapping("/users")
    public List<UserRow> listUsers() {
        Map<Long, Instant> lastSaved = saves.findAll().stream()
                .collect(Collectors.toMap(GameSave::getUserId, GameSave::getUpdatedAt, (a, b) -> a));
        return users.findAll().stream()
                .sorted(java.util.Comparator.comparing(User::getCreatedAt))
                .map(u -> new UserRow(u.getId(), u.getUsername(), u.isAdmin(), u.getCreatedAt(), lastSaved.get(u.getId())))
                .toList();
    }

    /** Deletes the account and its save. Its open sessions stop working at their next request. */
    @Transactional
    @DeleteMapping("/users/{id}")
    public Map<String, Object> deleteUser(@PathVariable long id) {
        User user = users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND"));
        if (user.isAdmin()) throw new ApiException(HttpStatus.BAD_REQUEST, "CANNOT_DELETE_ADMIN");
        saves.findById(id).ifPresent(saves::delete);
        users.delete(user);
        return Map.of("ok", true);
    }
}
