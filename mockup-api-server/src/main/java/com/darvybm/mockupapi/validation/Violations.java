package com.darvybm.mockupapi.validation;

import jakarta.validation.ConstraintValidatorContext;

/** Helpers to report field-level violations from class-level validators. */
final class Violations {

  private Violations() {}

  /** Adds a violation bound to the given property and returns {@code false}. */
  static boolean reject(ConstraintValidatorContext context, String property, String message) {
    context.disableDefaultConstraintViolation();
    context
        .buildConstraintViolationWithTemplate(message)
        .addPropertyNode(property)
        .addConstraintViolation();
    return false;
  }
}
