package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.enums.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Administrative update of a user. The username cannot be changed. */
public record UserUpdateRequest(
    @NotBlank @Size(max = 100) String name,
    @NotBlank @Email @Size(max = 254) String email,
    @NotNull UserRole role,
    boolean enabled) {}
