package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.enums.ErrorFormat;
import com.darvybm.mockupapi.model.enums.NamingConvention;
import com.darvybm.mockupapi.model.enums.PaginationStyle;
import com.darvybm.mockupapi.model.enums.ResponseEnvelope;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public record ProjectSettingsRequest(
    @NotNull PaginationStyle paginationStyle,
    @NotNull ResponseEnvelope responseEnvelope,
    @NotNull NamingConvention namingConvention,
    @NotNull ErrorFormat errorFormat,
    boolean corsEnabled,
    @Size(max = 20) List<String> allowedOrigins,
    @Min(0) @Max(10_000) int defaultDelayMs) {}
