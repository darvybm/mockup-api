package com.darvybm.mockupapi.model.entity;

import com.darvybm.mockupapi.model.enums.AuthType;
import com.darvybm.mockupapi.validation.ValidAuthSettings;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/**
 * Authentication a project's mock API requires from callers. Which fields are mandatory depends on
 * {@link #type}; see {@link ValidAuthSettings}.
 */
@Getter
@Setter
@Embeddable
@ValidAuthSettings
public class AuthSettings {

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(name = "auth_type", nullable = false, length = 20)
  private AuthType type = AuthType.NONE;

  @Size(max = 100)
  @Pattern(regexp = "^[A-Za-z0-9-]+$", message = "must be a valid HTTP header name")
  @Column(name = "auth_api_key_header", length = 100)
  private String apiKeyHeader;

  @Size(max = 255)
  @Column(name = "auth_api_key_value", length = 255)
  private String apiKeyValue;

  @Size(max = 512)
  @Column(name = "auth_jwt_secret", length = 512)
  private String jwtSecret;

  @Size(max = 100)
  @Column(name = "auth_basic_username", length = 100)
  private String basicUsername;

  @Size(max = 255)
  @Column(name = "auth_basic_password", length = 255)
  private String basicPassword;
}
