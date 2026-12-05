package com.darvybm.mockupapi.dto.response;

import com.darvybm.mockupapi.model.enums.ErrorFormat;
import com.darvybm.mockupapi.model.enums.NamingConvention;
import com.darvybm.mockupapi.model.enums.PaginationStyle;
import com.darvybm.mockupapi.model.enums.ResponseEnvelope;
import java.util.List;

public record ProjectSettingsResponse(
    PaginationStyle paginationStyle,
    ResponseEnvelope responseEnvelope,
    NamingConvention namingConvention,
    ErrorFormat errorFormat,
    boolean corsEnabled,
    List<String> allowedOrigins,
    int defaultDelayMs) {}
