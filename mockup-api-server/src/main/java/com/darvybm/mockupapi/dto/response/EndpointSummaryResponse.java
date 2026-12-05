package com.darvybm.mockupapi.dto.response;

import com.darvybm.mockupapi.model.enums.HttpMethod;
import java.time.Instant;
import java.util.UUID;

/** Lightweight endpoint view for lists. */
public record EndpointSummaryResponse(
    UUID id,
    String name,
    HttpMethod method,
    String pathTemplate,
    boolean enabled,
    Instant expiresAt,
    int responseCount,
    Instant updatedAt) {}
