package org.Water4425;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.Water4425.auth.AuthService;
import org.Water4425.auth.User;
import org.Water4425.auth.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

/** Without WOLLY_ADMIN_PASSWORD no account exists after the first start. */
@SpringBootTest(properties = {"wolly.admin-password=", "spring.datasource.url=jdbc:h2:mem:noadmin;DB_CLOSE_DELAY=-1"})
@AutoConfigureMockMvc
class NoDefaultAdministratorTest {
    @Autowired
    MockMvc mvc;

    @Autowired
    UserRepository users;

    @Autowired
    AuthService auth;

    @Test
    void noAdministratorIsCreatedByDefault() throws Exception {
        assertThat(users.count()).isZero();
        assertThat(auth.hasAdministrator()).isFalse();
        mvc.perform(post("/api/auth/login").header("X-Wolly", "1").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"Administrator\",\"password\":\"Admin-Pass-2026!\"}"))
                .andExpect(status().isUnauthorized());

        // an "Administrator" account from an older version keeps its rights
        users.save(new User(User.ADMIN_NAME, "$2a$12$abcdefghijklmnopqrstuuJ7aWz7f2CkAm1vYb0gPDYBPaPg.Ztyq"));
        auth.setUpAdministrator(null);
        assertThat(users.findByUsernameKey(User.ADMIN_KEY).orElseThrow().isAdmin()).isTrue();
        users.deleteAll();
    }
}
