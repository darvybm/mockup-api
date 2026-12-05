package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.enums.ErrorFormat;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpHeaders;

/**
 * Immutable outcome of resolving a request against the database. It carries everything needed to
 * answer, so the response (including simulated latency) is produced after the transaction ends.
 */
public sealed interface Resolution {

  /** The project-level settings that shape every response, including errors. */
  record ProjectContext(
      UUID projectId, ErrorFormat errorFormat, boolean corsEnabled, List<String> allowedOrigins) {}

  /** No project exists for the public id. */
  record ProjectNotFound() implements Resolution {}

  /** The request is answered with an error (404, 405, 401, 410). */
  record Rejected(ProjectContext project, int status, String message, HttpHeaders headers)
      implements Resolution {}

  /** A CORS preflight request for a path that exists. */
  record Preflight(ProjectContext project, Set<String> allowedMethods) implements Resolution {}

  /** A matched endpoint and the response chosen for this request. */
  record Respond(ProjectContext project, UUID endpointId, UUID responseId, ResponsePlan plan)
      implements Resolution {}

  /** What to send back, decided while the entities were loaded. */
  record ResponsePlan(
      int status,
      String contentType,
      Map<String, String> headers,
      String body,
      Duration delay,
      boolean fail,
      int failureStatus) {}
}
