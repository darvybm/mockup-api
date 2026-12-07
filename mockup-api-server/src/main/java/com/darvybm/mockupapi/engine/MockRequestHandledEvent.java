package com.darvybm.mockupapi.engine;

import java.time.Instant;
import java.util.UUID;

/**
 * Published after the engine answers a request; the inspector records it. Identifiers are {@code
 * null} when the request did not reach that far.
 *
 * @param request the request as received
 * @param response the response as sent
 */
public record MockRequestHandledEvent(
    UUID projectId,
    UUID endpointId,
    UUID responseId,
    String method,
    String path,
    int status,
    long durationMs,
    Instant handledAt,
    IncomingRequest request,
    EngineResponse response) {}
