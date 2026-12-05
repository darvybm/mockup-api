package com.darvybm.mockupapi.model.entity;

import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import com.darvybm.mockupapi.validation.ValidResponseRule;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * A condition on the incoming request, e.g. header {@code X-Role} equals {@code admin}. Column
 * names avoid the SQL reserved words {@code key} and {@code value}.
 */
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(
    name = "response_rules",
    indexes = @Index(name = "idx_rules_response", columnList = "response_id"))
@ValidResponseRule
public class ResponseRule extends BaseEntity {

  @NotNull
  @Setter(AccessLevel.PACKAGE)
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "response_id", nullable = false)
  private EndpointResponse response;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private RuleSource source;

  /** Header name, query or path parameter name, or JSON path for body rules. */
  @NotBlank
  @Size(max = 200)
  @Column(name = "rule_key", nullable = false, length = 200)
  private String key;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private RuleOperator operator;

  @Size(max = 1000)
  @Column(name = "rule_value", length = 1000)
  private String value;

  public ResponseRule(RuleSource source, String key, RuleOperator operator, String value) {
    this.source = source;
    this.key = key;
    this.operator = operator;
    this.value = value;
  }
}
