package com.darvybm.mockupapi.validation;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Validator;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Validates a whole aggregate before it is saved, so cross-field rules surface as a 400 response
 * with precise field paths (e.g. {@code responses[1].body}) instead of failing at flush time.
 */
@Component
@RequiredArgsConstructor
public class EntityValidator {

  private final Validator validator;

  public <T> void validate(T entity) {
    Set<ConstraintViolation<T>> violations = validator.validate(entity);
    if (!violations.isEmpty()) {
      throw new ConstraintViolationException(violations);
    }
  }
}
