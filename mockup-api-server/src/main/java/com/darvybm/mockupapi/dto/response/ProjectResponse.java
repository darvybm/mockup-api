package com.darvybm.mockupapi.dto.response;

import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

public record ProjectResponse(
    UUID id,
    String name,
    @Nullable String description,
    String publicId,
    ProjectSettingsResponse settings,
    AuthSettingsResponse auth,
    int endpointCount,
    Instant createdAt,
    Instant updatedAt) {}
