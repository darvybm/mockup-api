package com.darvybm.mockupapi.validation;

import com.darvybm.mockupapi.model.entity.EndpointResponse;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

/** Validates {@link ValidEndpointResponse}. */
public class EndpointResponseValidator
    implements ConstraintValidator<ValidEndpointResponse, EndpointResponse> {

  @Override
  public boolean isValid(EndpointResponse response, ConstraintValidatorContext context) {
    if (response == null) {
      return true;
    }
    if (response.getDelayMinMs() > response.getDelayMaxMs()) {
      return Violations.reject(
          context, "delayMinMs", "must be less than or equal to the maximum delay");
    }
    if (hasBody(response)
        && !response.isTemplated()
        && JsonSupport.isJsonContentType(response.getContentType())
        && !JsonSupport.isValidJson(response.getBody())) {
      return Violations.reject(context, "body", "must be valid JSON for a JSON content type");
    }
    if (response.isDefaultResponse() && !response.getRules().isEmpty()) {
      return Violations.reject(context, "rules", "must be empty for the default response");
    }
    if (!response.isDefaultResponse() && response.getRules().isEmpty()) {
      return Violations.reject(
          context, "rules", "must contain at least one rule for a conditional response");
    }
    return true;
  }

  private static boolean hasBody(EndpointResponse response) {
    return response.getBody() != null && !response.getBody().isBlank();
  }
}
