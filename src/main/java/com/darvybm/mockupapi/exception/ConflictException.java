package com.darvybm.mockupapi.exception;

import org.springframework.http.HttpStatus;

/** The request conflicts with the current state, e.g. a duplicate name or route. */
public class ConflictException extends ApplicationException {

  public ConflictException(String message) {
    super(HttpStatus.CONFLICT, "conflict", "Conflict", message);
  }
}
