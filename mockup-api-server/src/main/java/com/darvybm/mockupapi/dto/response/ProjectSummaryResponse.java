package com.darvybm.mockupapi.dto.response;

import java.time.Instant;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/** Lightweight project view for lists. */
public record ProjectSummaryResponse(
    UUID id,
    String name,
    @Nullable String description,
    String publicId,
    int endpointCount,
    Instant updatedAt) {}
