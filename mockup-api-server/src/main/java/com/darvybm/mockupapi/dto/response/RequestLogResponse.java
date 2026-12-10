package com.darvybm.mockupapi.dto.response;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * A request answered by the mock API with everything that was sent and received. Credential headers
 * are masked and bodies over 64 KB are cut.
 */
public record RequestLogResponse(
    UUID id,
    String method,
    String path,
    String query,
    int status,
    long durationMs,
    Instant handledAt,
    @Nullable UUID endpointId,
    @Nullable String endpointName,
    @Nullable String responseName,
    List<NameValue> queryParams,
    List<NameValue> requestHeaders,
    @Nullable String requestBody,
    boolean requestBodyTruncated,
    List<NameValue> responseHeaders,
    @Nullable String responseBody,
    boolean responseBodyTruncated) {}
