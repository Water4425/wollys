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
    JdbcTemplate jdbc;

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

        mvc.perform(put("/api/game/save").session(session).header("X-Wolly", "1")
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
        mvc.perform(put("/api/game/save").session(user).header("X-Wolly", "1")
                .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":1}")).andExpect(status().isOk());
        long id = ((Number) JsonPath.read(
                mvc.perform(get("/api/auth/me").session(user)).andReturn().getResponse().getContentAsString(), "$.id"))
                .longValue();

        MockHttpSession admin = admin();
        mvc.perform(delete("/api/admin/users/" + id).session(admin).header("X-Wolly", "1")).andExpect(status().isOk());
        mvc.perform(put("/api/game/save").session(user).header("X-Wolly", "1")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"cash\":2}"))
                .andExpect(status().isUnauthorized());
        assertThat(jdbc.queryForObject("select count(*) from game_saves where user_id = ?", Integer.class, id)).isZero();

        long adminId = ((Number) JsonPath.read(
                mvc.perform(get("/api/auth/me").session(admin)).andReturn().getResponse().getContentAsString(), "$.id"))
                .longValue();
        mvc.perform(delete("/api/admin/users/" + adminId).session(admin).header("X-Wolly", "1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("CANNOT_DELETE_ADMIN"));
    }

    @Test
    void guardsGameApiAndTotp() throws Exception {
        mvc.perform(get("/api/game/save")).andExpect(status().isUnauthorized());
        MockHttpSession session = register("dirk");
        mvc.perform(put("/api/game/save").session(session).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("CSRF_HEADER_MISSING"));
        mvc.perform(post("/api/auth/totp/setup").session(session).header("X-Wolly", "1"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("FEATURE_DISABLED"));
        mvc.perform(get("/api/auth/policy")).andExpect(jsonPath("$.totpAvailable").value(false));
    }
}
