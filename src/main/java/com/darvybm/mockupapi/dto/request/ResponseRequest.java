package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.enums.MatchMode;
import com.darvybm.mockupapi.validation.ValidHttpStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;

public record ResponseRequest(
    @NotBlank @Size(max = 100) String name,
    boolean defaultResponse,
    @Min(0) @Max(1000) int priority,
    MatchMode matchMode,
    @ValidHttpStatus int statusCode,
    @NotBlank @Size(max = 100) String contentType,
    @Size(max = 50) Map<String, String> headers,
    @Size(max = 60_000) String body,
    boolean templated,
    @Min(0) @Max(10_000) int delayMinMs,
    @Min(0) @Max(10_000) int delayMaxMs,
    @Min(0) @Max(100) int failureRate,
    Integer failureStatusCode,
    @Valid @Size(max = 20) List<RuleRequest> rules) {}
