package com.darvybm.mockupapi.dto.response;

import java.time.Instant;
import java.util.UUID;

public record ProjectResponse(
    UUID id,
    String name,
    String description,
    String publicId,
    ProjectSettingsResponse settings,
    AuthSettingsResponse auth,
    int endpointCount,
    Instant createdAt,
    Instant updatedAt) {}
