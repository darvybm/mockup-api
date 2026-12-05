package com.darvybm.mockupapi.dto.response;

import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import java.util.UUID;

/** Output view of a response rule. */
public record ResponseRuleDto(
    UUID id, RuleSource source, String key, RuleOperator operator, String value) {}
