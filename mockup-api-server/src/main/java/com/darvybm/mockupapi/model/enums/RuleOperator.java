package com.darvybm.mockupapi.model.enums;

/** Comparison applied by a rule to the inspected request value. */
public enum RuleOperator {
  EQUALS,
  NOT_EQUALS,
  CONTAINS,
  REGEX,
  EXISTS,
  NOT_EXISTS;

  /** Returns whether this operator compares against an expected value. */
  public boolean requiresValue() {
    return this != EXISTS && this != NOT_EXISTS;
  }
}
