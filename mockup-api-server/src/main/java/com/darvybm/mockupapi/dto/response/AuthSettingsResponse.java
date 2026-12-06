package com.darvybm.mockupapi.dto.response;

import com.darvybm.mockupapi.model.enums.AuthType;
import org.jspecify.annotations.Nullable;

/** Authentication settings without secrets: only whether each secret is configured. */
public record AuthSettingsResponse(
    AuthType type,
    @Nullable String apiKeyHeader,
    boolean apiKeyConfigured,
    boolean jwtSecretConfigured,
    @Nullable String basicUsername,
    boolean basicPasswordConfigured) {}
