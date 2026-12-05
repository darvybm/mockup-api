package com.darvybm.mockupapi.dto.response;

import java.time.Instant;
import java.util.UUID;

/** Lightweight project view for lists. */
public record ProjectSummaryResponse(
    UUID id,
    String name,
    String description,
    String publicId,
    int endpointCount,
    Instant updatedAt) {}
