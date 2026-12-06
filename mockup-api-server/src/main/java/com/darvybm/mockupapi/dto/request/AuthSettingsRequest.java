package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.enums.AuthType;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Authentication settings of a project. Secret fields ({@code apiKeyValue}, {@code jwtSecret},
 * {@code basicPassword}) are write-only: leaving one {@code null} keeps the stored value.
 */
public record AuthSettingsRequest(
    @NotNull AuthType type,
    @Size(max = 100) String apiKeyHeader,
    @Size(max = 255) String apiKeyValue,
    @Size(max = 512) String jwtSecret,
    @Size(max = 100) String basicUsername,
    @Size(max = 255) String basicPassword) {}
