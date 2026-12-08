package org.Water4425;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.sql.Timestamp;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import jakarta.servlet.http.Cookie;
import org.Water4425.admin.AddUserCommand;
import org.Water4425.common.BuildInfo;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class AuthApiTest {
    static final String PASSWORD = "Wolly-Bear-2026";

    @Autowired
    MockMvc mvc;

    @Autowired
    BuildInfo buildInfo;

    /** The version the page sends; "dev" when this server has no built frontend (no checks then). */
    String currentBuild() {
        return buildInfo.build() == null ? "dev" : buildInfo.build();
    }

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AddUserCommand addUser;

    private MockHttpSession login(String name, String password) throws Exception {
        MvcResult r = mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + name + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return (MockHttpSession) r.getRequest().getSession(false);
    }

    private MockHttpSession admin() throws Exception {
        return login("Administrator", "Admin-Pass-2026!");
    }

    private String invite() throws Exception {
        MvcResult r = mvc.perform(post("/api/admin/invites").session(admin()).header("X-Wolly", "1"))
                .andExpect(status().isOk())
                .andReturn();
        return JsonPath.read(r.getResponse().getContentAsString(), "$.token");
    }

    private org.springframework.test.web.servlet.ResultActions registerWith(String name, String invite) throws Exception {
        return mvc.perform(post("/api/auth/register").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"" + name + "\",\"password\":\"" + PASSWORD + "\",\"invite\":"
                        + (invite == null ? "null" : "\"" + invite + "\"") + "}"));
    }

    private MockHttpSession register(String name) throws Exception {
        MvcResult r = registerWith(name, invite())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(name))
                .andExpect(jsonPath("$.admin").value(false))
                .andReturn();
        return (MockHttpSession) r.getRequest().getSession(false);
    }

    @Test
    void registerLoginAndSaveGame() throws Exception {
        MockHttpSession session = register("anna");
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk());

        mvc.perform(put("/api/game/save").session(session).header("X-Wolly", "1").header("X-Wolly-Build", currentBuild())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":42}"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/game/save").session(session))
                .andExpect(status().isOk()).andExpect(content().json("{\"cash\":42}"));

        login("ANNA", PASSWORD);
        mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"anna\",\"password\":\"wrong-Password1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("INVALID_CREDENTIALS"));
    }

    @Test
    void registrationNeedsAValidUnusedInvite() throws Exception {
        registerWith("nobody", null).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("INVITE_INVALID"));
        registerWith("nobody", "made-up-token").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("INVITE_INVALID"));

        String token = invite();
        mvc.perform(get("/api/auth/invite/" + token)).andExpect(jsonPath("$.valid").value(true));
        registerWith("ella", token).andExpect(status().isOk());
        // used once: now it is gone
        mvc.perform(get("/api/auth/invite/" + token)).andExpect(jsonPath("$.valid").value(false));
        registerWith("frank", token).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("INVITE_INVALID"));
    }

    @Test
    void failedRegistrationDoesNotUseUpTheInvite() throws Exception {
        register("gina");
        String token = invite();
        registerWith("Gina", token).andExpect(status().isConflict()); // name taken
        mvc.perform(get("/api/auth/invite/" + token)).andExpect(jsonPath("$.valid").value(true));
        registerWith("hugo", token).andExpect(status().isOk());
    }

    @Test
    void invitesExpireAfterAnHour() throws Exception {
        String token = invite();
        jdbc.update("update invites set expires_at = ?", Timestamp.from(Instant.now().minusSeconds(1)));
        mvc.perform(get("/api/auth/invite/" + token)).andExpect(jsonPath("$.valid").value(false));
        registerWith("ivan", token).andExpect(status().isForbidden());

        MvcResult r = mvc.perform(post("/api/admin/invites").session(admin()).header("X-Wolly", "1")).andReturn();
        Instant expires = Instant.parse(JsonPath.read(r.getResponse().getContentAsString(), "$.expiresAt"));
        assertThat(expires).isBetween(Instant.now().plusSeconds(3590), Instant.now().plusSeconds(3610));
    }

    @Test
    void onlyTheAdministratorManagesInvitesAndUsers() throws Exception {
        MockHttpSession user = register("jan");
        mvc.perform(post("/api/admin/invites").session(user).header("X-Wolly", "1"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("ADMIN_ONLY"));
        mvc.perform(get("/api/admin/users").session(user)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/users")).andExpect(status().isUnauthorized());

        MockHttpSession admin = admin();
        mvc.perform(get("/api/auth/me").session(admin)).andExpect(jsonPath("$.admin").value(true));
        mvc.perform(get("/api/admin/users").session(admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.username == 'jan')]").exists());
        mvc.perform(get("/api/admin/invites").session(admin)).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.usedBy == 'jan')]").exists());
    }

    @Test
    void administratorDeletesUsersAndTheirSessionsStopWorking() throws Exception {
        MockHttpSession user = register("kees");
        mvc.perform(put("/api/game/save").session(user).header("X-Wolly", "1").header("X-Wolly-Build", currentBuild())
                .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":1}")).andExpect(status().isOk());
        long id = ((Number) JsonPath.read(
                mvc.perform(get("/api/auth/me").session(user)).andReturn().getResponse().getContentAsString(), "$.id"))
                .longValue();

        MockHttpSession admin = admin();
        mvc.perform(delete("/api/admin/users/" + id).session(admin).header("X-Wolly", "1")).andExpect(status().isOk());
        mvc.perform(put("/api/game/save").session(user).header("X-Wolly", "1").header("X-Wolly-Build", currentBuild())
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":2}"))
                .andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("select count(*) from game_saves where user_id = ?", Integer.class, id)).isZero();

        long adminId = ((Number) JsonPath.read(
                mvc.perform(get("/api/auth/me").session(admin)).andReturn().getResponse().getContentAsString(), "$.id"))
                .longValue();
        mvc.perform(delete("/api/admin/users/" + adminId).session(admin).header("X-Wolly", "1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("CANNOT_DELETE_SELF"));
    }

    @Test
    void guardsGameApi() throws Exception {
        mvc.perform(get("/api/game/save")).andExpect(status().isUnauthorized());
        MockHttpSession session = register("dirk");
        mvc.perform(put("/api/game/save").session(session).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("CSRF_HEADER_MISSING"));
        mvc.perform(post("/api/auth/totp/setup").session(session).header("X-Wolly", "1"))
                .andExpect(status().isNotFound()); // two-factor login was removed
    }

    @Test
    void rememberMeKeepsYouLoggedInWithoutTheSession() throws Exception {
        register("lotte");
        MvcResult r = mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"lotte\",\"password\":\"" + PASSWORD + "\",\"rememberMe\":true}"))
                .andExpect(status().isOk()).andReturn();
        Cookie remember = r.getResponse().getCookie("WOLLYREMEMBER");
        assertThat(remember).isNotNull();
        assertThat(remember.getMaxAge()).isEqualTo(30 * 24 * 3600);
        assertThat(remember.isHttpOnly()).isTrue();

        // a fresh browser session (or a restarted server) with only the cookie
        mvc.perform(get("/api/auth/me").cookie(remember)).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("lotte"));
        mvc.perform(get("/api/game/save").cookie(remember)).andExpect(status().is2xxSuccessful());

        // logging out forgets it
        mvc.perform(post("/api/auth/logout").cookie(remember).header("X-Wolly", "1")).andExpect(status().isOk());
        mvc.perform(get("/api/auth/me").cookie(remember)).andExpect(status().isUnauthorized());

        // without remember me there is no such cookie
        MvcResult plain = mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"lotte\",\"password\":\"" + PASSWORD + "\"}")).andReturn();
        assertThat(plain.getResponse().getCookie("WOLLYREMEMBER")).isNull();
    }

    @Test
    void addUserCommandCreatesAccountsAndAdministrators() throws Exception {
        assertThat(addUser.execute(new DefaultApplicationArguments(
                "--adduser", "--username=john", "--password=", "--administrator=true"))).isEqualTo(1); // empty
        assertThat(addUser.execute(new DefaultApplicationArguments(
                "--adduser", "--username=simple", "--password=coolpassword123"))).isZero(); // no rules any more
        login("simple", "coolpassword123");
        assertThat(addUser.execute(new DefaultApplicationArguments(
                "--adduser", "--username=john", "--password=Cool-password-123", "--administrator=true"))).isZero();
        assertThat(addUser.execute(new DefaultApplicationArguments(
                "--adduser", "--username=John", "--password=Cool-password-123"))).isEqualTo(1); // taken
        assertThat(addUser.execute(new DefaultApplicationArguments(
                "--adduser", "--username=mila", "--password=Cool-password-123"))).isZero();

        MockHttpSession john = login("john", "Cool-password-123");
        mvc.perform(get("/api/auth/me").session(john)).andExpect(jsonPath("$.admin").value(true));
        mvc.perform(get("/api/admin/users").session(john)).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.username == 'john')].admin").value(true));
        MockHttpSession mila = login("mila", "Cool-password-123");
        mvc.perform(get("/api/admin/users").session(mila)).andExpect(status().isForbidden());

        // an extra administrator can be deleted by another administrator, but nobody deletes themselves
        long johnId = ((Number) JsonPath.read(mvc.perform(get("/api/auth/me").session(john)).andReturn()
                .getResponse().getContentAsString(), "$.id")).longValue();
        mvc.perform(delete("/api/admin/users/" + johnId).session(john).header("X-Wolly", "1"))
                .andExpect(jsonPath("$.error").value("CANNOT_DELETE_SELF"));
        mvc.perform(delete("/api/admin/users/" + johnId).session(admin()).header("X-Wolly", "1"))
                .andExpect(status().isOk());
    }

    @Test
    void anOutdatedPageCannotSave() throws Exception {
        MockHttpSession session = register("olga");
        mvc.perform(get("/api/auth/version")).andExpect(status().isOk());
        if (buildInfo.build() == null) return; // no built frontend on this machine: nothing is checked
        mvc.perform(put("/api/game/save").session(session).header("X-Wolly", "1").header("X-Wolly-Build", "old-build")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":1}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("OUTDATED"));
        mvc.perform(put("/api/game/save").session(session).header("X-Wolly", "1") // pages from before the check
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":1}"))
                .andExpect(status().isConflict());
        mvc.perform(delete("/api/game/save").session(session).header("X-Wolly", "1").header("X-Wolly-Build", "old-build"))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/auth/version")).andExpect(jsonPath("$.build").value(buildInfo.build()));
    }

    @Test
    void theAdministratorCanResetAPlayersProgress() throws Exception {
        MockHttpSession player = register("rita");
        // the player's page loads its game, then saves
        String loadedAt = mvc.perform(get("/api/game/save").session(player))
                .andReturn().getResponse().getHeader("X-Wolly-Loaded-At");
        mvc.perform(put("/api/game/save").session(player).header("X-Wolly", "1").header("X-Wolly-Build", currentBuild())
                        .header("X-Wolly-Loaded-At", loadedAt).contentType(MediaType.APPLICATION_JSON).content("{\"cash\":99}"))
                .andExpect(status().isOk());
        Long id = jdbc.queryForObject("SELECT id FROM users WHERE username = 'rita'", Long.class);
        Thread.sleep(5);

        MockHttpSession admin = admin();
        mvc.perform(delete("/api/admin/users/" + id + "/save").session(player).header("X-Wolly", "1")).andExpect(status().isForbidden());
        mvc.perform(delete("/api/admin/users/" + id + "/save").session(admin).header("X-Wolly", "1")).andExpect(status().isOk());
        mvc.perform(delete("/api/admin/users/999999/save").session(admin).header("X-Wolly", "1")).andExpect(status().isNotFound());

        // the page that was still open may not put the old game back
        mvc.perform(put("/api/game/save").session(player).header("X-Wolly", "1").header("X-Wolly-Build", currentBuild())
                        .header("X-Wolly-Loaded-At", loadedAt).contentType(MediaType.APPLICATION_JSON).content("{\"cash\":99}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("RESET"));
        // after reloading, the store starts over and saves again
        Thread.sleep(5);
        var reload = mvc.perform(get("/api/game/save").session(player)).andExpect(status().isNoContent()).andReturn();
        mvc.perform(put("/api/game/save").session(player).header("X-Wolly", "1").header("X-Wolly-Build", currentBuild())
                        .header("X-Wolly-Loaded-At", reload.getResponse().getHeader("X-Wolly-Loaded-At"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":1}"))
                .andExpect(status().isOk());
    }

    @Test
    void clearingTheInviteHistoryKeepsLinksThatStillWork() throws Exception {
        register("ulla"); // uses up one invite
        String open = invite();
        MockHttpSession admin = admin();
        mvc.perform(delete("/api/admin/invites").session(register("vera")).header("X-Wolly", "1")).andExpect(status().isForbidden());
        mvc.perform(delete("/api/admin/invites").session(admin).header("X-Wolly", "1")).andExpect(status().isOk());
        mvc.perform(get("/api/admin/invites").session(admin))
                .andExpect(jsonPath("$[?(@.usedAt != null)]").isEmpty())
                .andExpect(jsonPath("$.length()").value(1));
        registerWith("wim", open).andExpect(status().isOk()); // the link that still worked still works
    }

    private org.springframework.test.web.servlet.ResultActions putJson(String url, MockHttpSession session, String json) throws Exception {
        return mvc.perform(put(url).session(session).header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON).content(json));
    }

    @Test
    void theAdministratorCanRenameAccountsAndSetPasswords() throws Exception {
        MockHttpSession player = register("xena");
        MockHttpSession admin = admin();
        Long id = jdbc.queryForObject("SELECT id FROM users WHERE username = 'xena'", Long.class);
        Long adminId = jdbc.queryForObject("SELECT id FROM users WHERE username = 'Administrator'", Long.class);

        putJson("/api/admin/users/" + id + "/username", player, "{\"username\":\"hacker\"}").andExpect(status().isForbidden());
        putJson("/api/admin/users/" + id + "/username", admin, "{\"username\":\"x\"}")
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error").value("INVALID_USERNAME"));
        // "Administrator" is a name like any other: the admin account can be renamed, and the name reused
        putJson("/api/admin/users/" + adminId + "/username", admin, "{\"username\":\"Boss2\"}").andExpect(status().isOk());
        putJson("/api/admin/users/" + id + "/username", admin, "{\"username\":\"Administrator\"}").andExpect(status().isOk());
        mvc.perform(get("/api/admin/users").session(player)).andExpect(status().isForbidden()); // no rights from the name
        putJson("/api/admin/users/" + id + "/username", admin, "{\"username\":\"Xena\"}").andExpect(status().isOk());
        putJson("/api/admin/users/" + adminId + "/username", admin, "{\"username\":\"Administrator\"}").andExpect(status().isOk());
        register("yara");
        putJson("/api/admin/users/" + id + "/username", admin, "{\"username\":\"Yara\"}")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("USERNAME_TAKEN"));
        putJson("/api/admin/users/" + id + "/username", admin, "{\"username\":\"Xena2\"}").andExpect(status().isOk());
        putJson("/api/admin/users/999999/username", admin, "{\"username\":\"nobody\"}").andExpect(status().isNotFound());
        // the player is still logged in after a rename, under the new name
        mvc.perform(get("/api/auth/me").session(player)).andExpect(jsonPath("$.username").value("Xena2"));

        putJson("/api/admin/users/" + id + "/password", admin, "{\"password\":\"\"}")
                .andExpect(jsonPath("$.error").value("WEAK_PASSWORD"));
        putJson("/api/admin/users/" + id + "/password", admin, "{\"password\":\"new-secret\"}").andExpect(status().isOk());
        // the player's open session ends; the old password no longer works, the new one does
        mvc.perform(get("/api/game/save").session(player)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"Xena2\",\"password\":\"" + PASSWORD + "\"}")).andExpect(status().isUnauthorized());
        MockHttpSession again = login("xena2", "new-secret");
        mvc.perform(get("/api/game/save").session(again)).andExpect(status().is2xxSuccessful());

        // an administrator changing their own password stays logged in
        putJson("/api/admin/users/" + adminId + "/password", admin, "{\"password\":\"Admin-Pass-2026!\"}").andExpect(status().isOk());
        mvc.perform(get("/api/admin/users").session(admin)).andExpect(status().isOk());
    }
}
