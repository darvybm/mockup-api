package com.darvybm.mockupapi.exception;

import org.springframework.http.HttpStatus;

/** A request parameter is not acceptable, e.g. sorting by a field that is not sortable. */
public class BadRequestException extends ApplicationException {

  public BadRequestException(String message) {
    super(HttpStatus.BAD_REQUEST, "invalid-parameter", "Invalid parameter", message);
  }
}
