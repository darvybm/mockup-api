package com.darvybm.mockupapi.dto.response;

import com.darvybm.mockupapi.model.enums.AuthType;

/** Authentication settings without secrets: only whether each secret is configured. */
public record AuthSettingsResponse(
    AuthType type,
    String apiKeyHeader,
    boolean apiKeyConfigured,
    boolean jwtSecretConfigured,
    String basicUsername,
    boolean basicPasswordConfigured) {}
