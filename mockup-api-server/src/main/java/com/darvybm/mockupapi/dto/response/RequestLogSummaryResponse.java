package com.darvybm.mockupapi.dto.response;

import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A request answered by the mock API, as listed by the inspector.
 *
 * @param query the query string without the leading {@code ?}, empty when there is none
 * @param endpointName the endpoint that answered, when the request matched one
 * @param responseName the response it sent, when the endpoint answered with one of its responses
 */
public record RequestLogSummaryResponse(
    UUID id,
    String method,
    String path,
    String query,
    int status,
    long durationMs,
    Instant handledAt,
    @Nullable UUID endpointId,
    @Nullable String endpointName,
    @Nullable String responseName) {}
