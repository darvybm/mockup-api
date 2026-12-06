package com.darvybm.mockupapi.validation;

import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.MockEndpoint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

/** Validates {@link SingleDefaultResponse}. */
public class SingleDefaultResponseValidator
    implements ConstraintValidator<SingleDefaultResponse, MockEndpoint> {

  @Override
  public boolean isValid(MockEndpoint endpoint, ConstraintValidatorContext context) {
    if (endpoint == null) {
      return true;
    }
    long defaults =
        endpoint.getResponses().stream().filter(EndpointResponse::isDefaultResponse).count();
    if (defaults != 1) {
      return Violations.reject(context, "responses", "must contain exactly one default response");
    }
    return true;
  }
}
