package com.darvybm.mockupapi.validation;

import com.darvybm.mockupapi.model.entity.AuthSettings;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.nio.charset.StandardCharsets;

/** Validates {@link ValidAuthSettings}. */
public class AuthSettingsValidator implements ConstraintValidator<ValidAuthSettings, AuthSettings> {

  /** HS256 requires a key of at least 256 bits. */
  static final int MIN_JWT_SECRET_BYTES = 32;

  @Override
  public boolean isValid(AuthSettings auth, ConstraintValidatorContext context) {
    if (auth == null || auth.getType() == null) {
      return true;
    }
    return switch (auth.getType()) {
      case NONE -> true;
      case API_KEY -> validateApiKey(auth, context);
      case BEARER -> validateBearer(auth, context);
      case BASIC -> validateBasic(auth, context);
    };
  }

  private boolean validateApiKey(AuthSettings auth, ConstraintValidatorContext context) {
    if (isBlank(auth.getApiKeyHeader())) {
      return Violations.reject(context, "apiKeyHeader", "is required for API key authentication");
    }
    if (isBlank(auth.getApiKeyValue())) {
      return Violations.reject(context, "apiKeyValue", "is required for API key authentication");
    }
    return true;
  }

  private boolean validateBearer(AuthSettings auth, ConstraintValidatorContext context) {
    String secret = auth.getJwtSecret();
    if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < MIN_JWT_SECRET_BYTES) {
      return Violations.reject(
          context, "jwtSecret", "must be at least " + MIN_JWT_SECRET_BYTES + " bytes long");
    }
    return true;
  }

  private boolean validateBasic(AuthSettings auth, ConstraintValidatorContext context) {
    if (isBlank(auth.getBasicUsername())) {
      return Violations.reject(context, "basicUsername", "is required for basic authentication");
    }
    if (isBlank(auth.getBasicPassword())) {
      return Violations.reject(context, "basicPassword", "is required for basic authentication");
    }
    return true;
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }
}
