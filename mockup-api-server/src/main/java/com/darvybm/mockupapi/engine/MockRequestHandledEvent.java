package com.darvybm.mockupapi.engine;

import java.time.Instant;
import java.util.UUID;

/**
 * Published after the engine answers a request. It is the extension point for the request
 * inspector; identifiers are {@code null} when the request did not reach that far.
 */
public record MockRequestHandledEvent(
    UUID projectId,
    UUID endpointId,
    UUID responseId,
    String method,
    String path,
    int status,
    long durationMs,
    Instant handledAt) {}
