package com.darvybm.mockupapi.service;

import com.darvybm.mockupapi.dto.response.RequestLogSummaryResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Pushes each recorded request to the inspectors open on its project, as Server-Sent Events. A
 * comment every 20 seconds keeps idle connections open through proxies; browsers reconnect on their
 * own when a connection times out.
 */
@Component
public class InspectorStream {

  static final String EVENT = "request";
  private static final long TIMEOUT_MS = Duration.ofMinutes(30).toMillis();

  private final Map<UUID, Set<SseEmitter>> emitters = new ConcurrentHashMap<>();

  public SseEmitter subscribe(UUID projectId) {
    SseEmitter emitter = new SseEmitter(TIMEOUT_MS);
    emitters.computeIfAbsent(projectId, id -> ConcurrentHashMap.newKeySet()).add(emitter);
    emitter.onCompletion(() -> remove(projectId, emitter));
    emitter.onTimeout(() -> remove(projectId, emitter));
    emitter.onError(error -> remove(projectId, emitter));
    send(projectId, emitter, SseEmitter.event().comment("connected"));
    return emitter;
  }

  public void publish(UUID projectId, RequestLogSummaryResponse request) {
    for (SseEmitter emitter : emitters.getOrDefault(projectId, Set.of())) {
      send(
          projectId,
          emitter,
          SseEmitter.event().name(EVENT).data(request, MediaType.APPLICATION_JSON));
    }
  }

  @Scheduled(fixedRate = 20_000)
  void heartbeat() {
    emitters.forEach((projectId, open) ->
        open.forEach(emitter -> send(projectId, emitter, SseEmitter.event().comment("ping"))));
  }

  /** Number of inspectors open on the project. */
  int subscribers(UUID projectId) {
    return emitters.getOrDefault(projectId, Set.of()).size();
  }

  private void send(UUID projectId, SseEmitter emitter, SseEmitter.SseEventBuilder event) {
    try {
      emitter.send(event);
    } catch (IOException | IllegalStateException e) {
      // The browser went away; the emitter is done.
      remove(projectId, emitter);
    }
  }

  private void remove(UUID projectId, SseEmitter emitter) {
    emitters.computeIfPresent(
        projectId,
        (id, open) -> {
          open.remove(emitter);
          return open.isEmpty() ? null : open;
        });
  }
}
