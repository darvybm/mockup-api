package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.enums.AuthMode;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import com.darvybm.mockupapi.validation.ValidPathTemplate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

/** A complete endpoint definition: an endpoint is always saved together with its responses. */
public record EndpointRequest(
    @NotBlank @Size(max = 100) String name,
    @Size(max = 1000) String description,
    @NotNull HttpMethod method,
    @NotBlank @Size(max = 255) @ValidPathTemplate String pathTemplate,
    boolean enabled,
    @Future Instant expiresAt,
    AuthMode authMode,
    @NotEmpty @Valid @Size(max = 20) List<ResponseRequest> responses) {}
