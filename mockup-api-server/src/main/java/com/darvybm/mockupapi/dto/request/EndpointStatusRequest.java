package com.darvybm.mockupapi.dto.request;

import jakarta.validation.constraints.NotNull;

/** Partial update of an endpoint: whether it responds to calls. */
public record EndpointStatusRequest(@NotNull Boolean enabled) {}
