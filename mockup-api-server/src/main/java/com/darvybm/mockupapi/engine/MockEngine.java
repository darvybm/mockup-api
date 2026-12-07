package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.engine.Resolution.ProjectContext;
import com.darvybm.mockupapi.engine.Resolution.ResponsePlan;
import com.darvybm.mockupapi.model.enums.ErrorFormat;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;

/**
 * Answers calls to mock APIs. Resolution happens in a short transaction; simulated latency is
 * applied afterwards, so slow mocks never hold a database connection.
 */
@Service
@RequiredArgsConstructor
public class MockEngine {

  private final MockResolver resolver;
  private final EngineErrors errors;
  private final CorsSupport cors;
  private final Sleeper sleeper;
  private final ApplicationEventPublisher events;
  private final Clock clock;

  public EngineResponse handle(String publicId, IncomingRequest request) {
    long start = System.nanoTime();
    String instance = "/m/" + publicId + request.path();
    Resolution resolution = resolver.resolve(publicId, request);

    EngineResponse response =
        switch (resolution) {
          case Resolution.ProjectNotFound notFound ->
              errors.error(
                  404, "No mock API exists at this address", ErrorFormat.PROBLEM_DETAILS, instance);
          case Resolution.Rejected rejected ->
              withCors(
                  rejected.project(),
                  request,
                  errors.error(
                      rejected.status(),
                      rejected.message(),
                      rejected.project().errorFormat(),
                      instance,
                      rejected.headers()));
          case Resolution.Preflight preflight ->
              new EngineResponse(
                  204,
                  cors.preflight(
                      preflight.project(), request.headers(), preflight.allowedMethods()),
                  new byte[0]);
          case Resolution.Respond respond ->
              withCors(respond.project(), request, answer(respond, request, instance));
        };

    publish(resolution, request, response, start);
    return response;
  }

  private EngineResponse answer(
      Resolution.Respond respond, IncomingRequest request, String instance) {
    ResponsePlan plan = respond.plan();
    pause(plan.delay());
    if (plan.fail()) {
      return errors.error(
          plan.failureStatus(), "Simulated failure", respond.project().errorFormat(), instance);
    }

    HttpHeaders headers = new HttpHeaders();
    headers.setContentType(MediaType.parseMediaType(plan.contentType()));
    plan.headers().forEach(headers::set);
    byte[] body =
        "HEAD".equals(request.method()) || plan.body() == null
            ? new byte[0]
            : render(plan.body()).getBytes(StandardCharsets.UTF_8);
    return new EngineResponse(plan.status(), headers, body);
  }

  /** Extension point for response templates; bodies are currently sent as defined. */
  private String render(String body) {
    return body;
  }

  private EngineResponse withCors(
      ProjectContext project, IncomingRequest request, EngineResponse response) {
    cors.apply(project, request.headers(), response.headers());
    return response;
  }

  private void pause(Duration delay) {
    if (delay.isZero()) {
      return;
    }
    try {
      sleeper.sleep(delay);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  private void publish(
      Resolution resolution, IncomingRequest request, EngineResponse response, long start) {
    UUID projectId = null;
    UUID endpointId = null;
    UUID responseId = null;
    switch (resolution) {
      case Resolution.Respond respond -> {
        projectId = respond.project().projectId();
        endpointId = respond.endpointId();
        responseId = respond.responseId();
      }
      case Resolution.Rejected rejected -> projectId = rejected.project().projectId();
      case Resolution.Preflight preflight -> projectId = preflight.project().projectId();
      case Resolution.ProjectNotFound notFound -> {
        // No project to attribute the request to.
      }
    }
    long durationMs = Duration.ofNanos(System.nanoTime() - start).toMillis();
    events.publishEvent(
        new MockRequestHandledEvent(
            projectId,
            endpointId,
            responseId,
            request.method(),
            request.path(),
            response.status(),
            durationMs,
            clock.instant(),
            request,
            response));
  }
}
