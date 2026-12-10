package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.dto.response.RequestLogResponse;
import com.darvybm.mockupapi.dto.response.RequestLogSummaryResponse;
import com.darvybm.mockupapi.repository.RequestLogFilter;
import com.darvybm.mockupapi.security.CurrentUserProvider;
import com.darvybm.mockupapi.service.RequestLogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Tag(name = "Inspector", description = "Requests answered by a project's mock API")
@RestController
@RequestMapping("/api/projects/{projectId}/requests")
@RequiredArgsConstructor
public class RequestLogApiController {

  private final RequestLogService requestLogService;
  private final CurrentUserProvider currentUser;

  @Operation(
      summary = "List the latest requests",
      description =
          "Up to the last 500 requests of the last 7 days, newest first. Every filter is optional:"
              + " from and to (ISO instants), the endpoint or unmatched requests, the response,"
              + " and text searched in the path, query, headers and bodies.")
  @ProblemResponses({400, 404})
  @GetMapping
  public List<RequestLogSummaryResponse> list(
      @PathVariable UUID projectId,
      @RequestParam(required = false) @Nullable Instant from,
      @RequestParam(required = false) @Nullable Instant to,
      @RequestParam(required = false) @Nullable UUID endpointId,
      @RequestParam(defaultValue = "false") boolean unmatched,
      @RequestParam(required = false) @Nullable UUID responseId,
      @RequestParam(required = false) @Nullable String text) {
    return requestLogService.list(
        projectId,
        new RequestLogFilter(from, to, endpointId, unmatched, responseId, text),
        currentUser.getCurrentUser());
  }

  @Operation(
      summary = "Get a request",
      description = "Headers and bodies as sent; credential headers are masked.")
  @ProblemResponses({400, 404})
  @GetMapping("/{logId}")
  public RequestLogResponse get(@PathVariable UUID projectId, @PathVariable UUID logId) {
    return requestLogService.get(projectId, logId, currentUser.getCurrentUser());
  }

  @Operation(
      summary = "Follow new requests",
      description = "Server-Sent Events: a \"request\" event with each new request summary.")
  @ProblemResponses({400, 404})
  @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
  public SseEmitter stream(@PathVariable UUID projectId) {
    return requestLogService.subscribe(projectId, currentUser.getCurrentUser());
  }

  @Operation(summary = "Clear the requests")
  @ProblemResponses({400, 403, 404})
  @DeleteMapping
  public ResponseEntity<Void> clear(@PathVariable UUID projectId) {
    requestLogService.clear(projectId, currentUser.getCurrentUser());
    return ResponseEntity.noContent().build();
  }
}
