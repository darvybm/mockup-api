package com.darvybm.mockupapi.config;

import com.darvybm.mockupapi.validation.ValidPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

/**
 * Initial administrator, created on startup when no administrator exists. Configure it with the
 * environment variables {@code MOCKUPAPI_ADMIN_USERNAME}, {@code MOCKUPAPI_ADMIN_EMAIL} and {@code
 * MOCKUPAPI_ADMIN_PASSWORD}; without a password, a random one is generated and logged once.
 */
@Validated
@ConfigurationProperties(prefix = "mockupapi.admin")
public record AdminProperties(
    @DefaultValue("true") boolean bootstrapEnabled,
    @NotBlank @DefaultValue("admin") String username,
    @NotBlank @Email @DefaultValue("admin@example.com") String email,
    @ValidPassword String password) {}
