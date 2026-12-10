package com.darvybm.mockupapi.service;

import com.darvybm.mockupapi.engine.MockRequestHandledEvent;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Records every request the engine answers for a project. Recording runs on its own virtual thread,
 * so the mock answers without waiting for the database; the {@code test} profile records in place
 * to keep tests deterministic.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RequestLogRecorder {

  private final RequestLogService service;

  @Value("${mockupapi.inspector.async:true}")
  private boolean async;

  @EventListener
  public void onRequestHandled(MockRequestHandledEvent event) {
    if (event.projectId() == null) {
      return;
    }
    if (async) {
      Thread.ofVirtual().name("inspector-recorder").start(() -> record(event));
    } else {
      record(event);
    }
  }

  private void record(MockRequestHandledEvent event) {
    try {
      service.record(event);
    } catch (RuntimeException e) {
      log.warn("Could not record a request of project {}", event.projectId(), e);
    }
  }
}
