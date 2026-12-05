package com.darvybm.mockupapi.exception;

import org.springframework.http.HttpStatus;

/** The request is well-formed but breaks a business rule, e.g. deleting the last admin. */
public class BusinessRuleException extends ApplicationException {

  public BusinessRuleException(String message) {
    super(
        HttpStatus.UNPROCESSABLE_CONTENT,
        "business-rule-violation",
        "Business rule violated",
        message);
  }
}
