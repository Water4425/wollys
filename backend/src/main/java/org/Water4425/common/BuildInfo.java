package org.Water4425.common;

import java.io.InputStream;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * The version of the game this server serves: the id the frontend build writes to
 * static/version.json (and bakes into its code). Null when the server has no built frontend
 * (development with the Vite dev server); then no version checks are made.
 */
@Component
public class BuildInfo {
    private final String build;

    public BuildInfo(ObjectMapper mapper) {
        String id = null;
        ClassPathResource file = new ClassPathResource("static/version.json");
        if (file.exists()) {
            try (InputStream in = file.getInputStream()) {
                JsonNode node = mapper.readTree(in);
                JsonNode b = node == null ? null : node.get("build");
                if (b != null && b.isString() && !b.asString().isBlank()) id = b.asString();
            } catch (Exception e) {
                id = null;
            }
        }
        this.build = id;
    }

    public String build() {
        return build;
    }

    /**
     * Is a client that says it runs `clientBuild` out of date? Development clients ("dev") and
     * servers without a built frontend are never checked.
     */
    public boolean outdated(String clientBuild) {
        if (build == null || "dev".equals(clientBuild)) return false;
        return !build.equals(clientBuild);
    }
}
