package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.validation.ValidPassword;
import jakarta.validation.constraints.NotBlank;

/** An administrator setting a new password for another user. */
public record PasswordResetRequest(@NotBlank @ValidPassword String newPassword) {}
