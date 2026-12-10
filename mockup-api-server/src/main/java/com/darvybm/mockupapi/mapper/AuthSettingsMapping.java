package com.darvybm.mockupapi.mapper;

import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.response.AuthSettingsResponse;
import com.darvybm.mockupapi.model.entity.AuthSettings;

/** Maps authentication settings, shared by projects and endpoints with their own auth. */
final class AuthSettingsMapping {

  private AuthSettingsMapping() {}

  /** Copies the request onto the settings; secret fields left {@code null} keep their value. */
  static void apply(AuthSettingsRequest request, AuthSettings auth) {
    auth.setType(request.type());
    auth.setApiKeyHeader(blankToNull(request.apiKeyHeader()));
    auth.setBasicUsername(blankToNull(request.basicUsername()));
    if (request.apiKeyValue() != null) {
      auth.setApiKeyValue(blankToNull(request.apiKeyValue()));
    }
    if (request.jwtSecret() != null) {
      auth.setJwtSecret(blankToNull(request.jwtSecret()));
    }
    if (request.basicPassword() != null) {
      auth.setBasicPassword(blankToNull(request.basicPassword()));
    }
  }

  /** The settings without secrets: only whether each one is configured. */
  static AuthSettingsResponse toResponse(AuthSettings auth) {
    return new AuthSettingsResponse(
        auth.getType(),
        auth.getApiKeyHeader(),
        auth.getApiKeyValue() != null,
        auth.getJwtSecret() != null,
        auth.getBasicUsername(),
        auth.getBasicPassword() != null);
  }

  /** A field-by-field copy, secrets included. */
  static AuthSettings copy(AuthSettings source) {
    AuthSettings copy = new AuthSettings();
    copy.setType(source.getType());
    copy.setApiKeyHeader(source.getApiKeyHeader());
    copy.setApiKeyValue(source.getApiKeyValue());
    copy.setJwtSecret(source.getJwtSecret());
    copy.setBasicUsername(source.getBasicUsername());
    copy.setBasicPassword(source.getBasicPassword());
    return copy;
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.strip();
  }
}
