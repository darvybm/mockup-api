package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.engine.Resolution.ProjectContext;
import java.time.Duration;
import java.util.Set;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

/**
 * Applies a project's CORS policy so mock APIs can be called from a browser. An empty list of
 * allowed origins means any origin.
 */
@Component
public class CorsSupport {

  static final Duration PREFLIGHT_MAX_AGE = Duration.ofMinutes(10);

  /** Adds CORS headers to a response when the request origin is allowed. */
  public void apply(ProjectContext project, HttpHeaders requestHeaders, HttpHeaders response) {
    String origin = requestHeaders.getOrigin();
    if (!project.corsEnabled() || origin == null || !isAllowed(project, origin)) {
      return;
    }
    response.setAccessControlAllowOrigin(origin);
    response.add(HttpHeaders.VARY, HttpHeaders.ORIGIN);
    response.set(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "*");
  }

  /** Builds the headers of a successful preflight response. */
  public HttpHeaders preflight(
      ProjectContext project, HttpHeaders requestHeaders, Set<String> allowedMethods) {
    HttpHeaders headers = new HttpHeaders();
    String origin = requestHeaders.getOrigin();
    if (origin == null || !isAllowed(project, origin)) {
      return headers;
    }
    apply(project, requestHeaders, headers);
    headers.set(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, String.join(", ", allowedMethods));
    String requestedHeaders = requestHeaders.getFirst(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS);
    if (requestedHeaders != null) {
      headers.set(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, requestedHeaders);
    }
    headers.setAccessControlMaxAge(PREFLIGHT_MAX_AGE);
    return headers;
  }

  private static boolean isAllowed(ProjectContext project, String origin) {
    return project.allowedOrigins().isEmpty()
        || project.allowedOrigins().contains("*")
        || project.allowedOrigins().contains(origin);
  }
}
