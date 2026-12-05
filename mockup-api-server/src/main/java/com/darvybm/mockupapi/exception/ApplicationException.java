package com.darvybm.mockupapi.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * Base class for expected, domain-level failures. Each subclass maps to an HTTP status and a stable
 * problem type, so API clients can react to it programmatically.
 */
@Getter
public abstract class ApplicationException extends RuntimeException {

  private final HttpStatus status;
  private final String type;
  private final String title;

  protected ApplicationException(HttpStatus status, String type, String title, String message) {
    super(message);
    this.status = status;
    this.type = type;
    this.title = title;
  }
}
