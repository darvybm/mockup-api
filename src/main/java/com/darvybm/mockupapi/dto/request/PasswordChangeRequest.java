package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.validation.ValidPassword;
import jakarta.validation.constraints.NotBlank;

/** A user changing their own password; the current one is required. */
public record PasswordChangeRequest(
    @NotBlank String currentPassword, @NotBlank @ValidPassword String newPassword) {}
