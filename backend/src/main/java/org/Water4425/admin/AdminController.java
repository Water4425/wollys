package org.Water4425.admin;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import jakarta.servlet.http.HttpServletRequest;
import org.Water4425.auth.AuthInterceptor;
import org.Water4425.auth.AuthService;
import org.Water4425.auth.RememberMeService;
import org.Water4425.auth.User;
import org.Water4425.auth.UserRepository;
import org.Water4425.common.ApiException;
import org.Water4425.game.GameSave;
import org.Water4425.game.GameSaveRepository;
import org.Water4425.game.ProgressReset;
import org.Water4425.game.ProgressResetRepository;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Only administrators get here: AuthInterceptor checks that for every /api/admin/ request. */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final InviteService invites;
    private final UserRepository users;
    private final GameSaveRepository saves;
    private final ProgressResetRepository resets;
    private final RememberMeService rememberMe;
    private final AuthService auth;

    public AdminController(InviteService invites, UserRepository users, GameSaveRepository saves, ProgressResetRepository resets,
            RememberMeService rememberMe, AuthService auth) {
        this.auth = auth;
        this.resets = resets;
        this.invites = invites;
        this.users = users;
        this.saves = saves;
        this.rememberMe = rememberMe;
    }

    public record InviteView(long id, Instant createdAt, Instant expiresAt, Instant usedAt, String usedBy) {}

    public record RenameRequest(String username) {}

    public record PasswordRequest(String password) {}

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

    /** Renames an account. */
    @PutMapping("/users/{id}/username")
    public Map<String, Object> rename(@PathVariable long id, @RequestBody RenameRequest body) {
        User user = auth.rename(id, body.username() == null ? null : body.username().trim());
        return Map.of("ok", true, "username", user.getUsername());
    }

    /**
     * Sets a new password. The account's other sessions and remember-me logins end; an administrator
     * changing their own password stays logged in here.
     */
    @PutMapping("/users/{id}/password")
    public Map<String, Object> setPassword(@PathVariable long id, @RequestBody PasswordRequest body, HttpServletRequest http) {
        User user = auth.setPassword(id, body.password());
        rememberMe.forgetUser(id);
        if (user.getId().equals(AuthInterceptor.currentUserId(http))) {
            http.getSession(false).setAttribute(AuthInterceptor.SESSION_PASSWORD, AuthInterceptor.passwordFingerprint(user));
        }
        return Map.of("ok", true);
    }

    /** Clears the invite history (used and expired invites); links that still work stay. */
    @DeleteMapping("/invites")
    public Map<String, Object> clearInviteHistory() {
        return Map.of("ok", true, "deleted", invites.clearHistory());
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

    /** Deletes the account and its save. Nobody deletes themselves, so one administrator always remains. Its open sessions stop working at their next request. */
    @Transactional
    @DeleteMapping("/users/{id}")
    public Map<String, Object> deleteUser(@PathVariable long id, HttpServletRequest http) {
        User user = users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND"));
        if (user.getId().equals(AuthInterceptor.currentUserId(http))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "CANNOT_DELETE_SELF");
        }
        saves.findById(id).ifPresent(saves::delete);
        resets.findById(id).ifPresent(resets::delete);
        rememberMe.forgetUser(id);
        users.delete(user);
        return Map.of("ok", true);
    }

    /**
     * Resets a player's progress: their save is deleted, and a page of theirs that is still open may
     * not save the old game back (it is told to reload and starts over).
     */
    @Transactional
    @DeleteMapping("/users/{id}/save")
    public Map<String, Object> resetProgress(@PathVariable long id) {
        users.findById(id).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND"));
        saves.findById(id).ifPresent(saves::delete);
        resets.save(new ProgressReset(id, Instant.now()));
        return Map.of("ok", true);
    }
}
