package com.darvybm.mockupapi.dto.response;

import com.darvybm.mockupapi.model.enums.AuthMode;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Full endpoint view, including every response and rule. */
public record EndpointDetailResponse(
    UUID id,
    UUID projectId,
    String name,
    String description,
    HttpMethod method,
    String pathTemplate,
    boolean enabled,
    Instant expiresAt,
    AuthMode authMode,
    List<EndpointResponseDto> responses,
    Instant createdAt,
    Instant updatedAt) {}
