package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.validation.ValidPassword;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record UserCreateRequest(
    @NotBlank @Size(max = 100) String name,
    @NotBlank
        @Size(min = 3, max = 50)
        @Pattern(
            regexp = "^[A-Za-z0-9._-]+$",
            message = "may only contain letters, digits, '.', '_' and '-'")
        String username,
    @NotBlank @Email @Size(max = 254) String email,
    @NotBlank @ValidPassword String password,
    @NotNull UserRole role) {}
