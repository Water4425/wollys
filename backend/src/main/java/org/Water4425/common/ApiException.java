package org.Water4425.common;

import java.util.List;
import org.springframework.http.HttpStatus;

/**
 * An error that is returned to the client as {@code {"error": CODE, "details": [...]}}.
 * Codes are stable identifiers that the frontend translates (English / Dutch).
 */
public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final List<String> details;

    public ApiException(HttpStatus status, String code) {
        this(status, code, List.of());
    }

    public ApiException(HttpStatus status, String code, List<String> details) {
        super(code);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }
    public List<String> details() { return details; }
}
