package com.darvybm.mockupapi.exception;

import java.net.URI;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;

/** Factory for RFC 9457 problem details with stable, documented type URIs. */
public final class ProblemDetails {

  public static final String TYPE_BASE_URI = "https://mockupapi.darvybm.com/problems/";
  public static final String VALIDATION_TYPE = "validation-error";
  public static final String INTERNAL_ERROR_TYPE = "internal-error";

  private ProblemDetails() {}

  public static ProblemDetail create(
      HttpStatusCode status, String type, String title, String detail) {
    ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
    problem.setType(typeUri(type));
    problem.setTitle(title);
    return problem;
  }

  public static ProblemDetail validation(List<InvalidField> errors) {
    String detail =
        errors.size() == 1
            ? "The request contains 1 invalid field"
            : "The request contains " + errors.size() + " invalid fields";
    ProblemDetail problem =
        create(HttpStatus.BAD_REQUEST, VALIDATION_TYPE, "Validation failed", detail);
    problem.setProperty("errors", errors);
    return problem;
  }

  public static URI typeUri(String type) {
    return URI.create(TYPE_BASE_URI + type);
  }

  /** Derives a type from the status reason phrase, e.g. 405 becomes {@code method-not-allowed}. */
  public static String typeFor(HttpStatusCode status) {
    HttpStatus resolved = HttpStatus.resolve(status.value());
    if (resolved == null) {
      return "http-" + status.value();
    }
    return resolved.getReasonPhrase().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-");
  }

  /** Human-readable title for a status, e.g. {@code Method Not Allowed}. */
  public static String titleFor(HttpStatusCode status) {
    HttpStatus resolved = HttpStatus.resolve(status.value());
    return resolved == null ? "HTTP " + status.value() : resolved.getReasonPhrase();
  }
}
