package nl.wolly;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class AuthApiTest {
    @Autowired
    MockMvc mvc;

    private MockHttpSession register(String name) throws Exception {
        MvcResult r = mvc.perform(post("/api/auth/register").header("X-Wolly", "1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + name + "\",\"password\":\"Wolly-Bear-2026\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value(name))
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

        mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"ANNA\",\"password\":\"Wolly-Bear-2026\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"anna\",\"password\":\"wrong-Password1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("INVALID_CREDENTIALS"));
    }

    @Test
    void rejectsWeakPasswordsAndDuplicates() throws Exception {
        mvc.perform(post("/api/auth/register").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"bob\",\"password\":\"password\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("WEAK_PASSWORD"));
        register("carla");
        mvc.perform(post("/api/auth/register").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"Carla\",\"password\":\"Wolly-Bear-2026\"}"))
                .andExpect(status().isConflict());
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
