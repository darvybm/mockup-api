package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record RuleRequest(
    @NotNull RuleSource source,
    @NotBlank @Size(max = 200) String key,
    @NotNull RuleOperator operator,
    @Size(max = 1000) String value) {}
