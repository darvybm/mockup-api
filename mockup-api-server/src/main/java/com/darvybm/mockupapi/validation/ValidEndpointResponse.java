package com.darvybm.mockupapi.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Checks cross-field rules of an endpoint response: delay range, JSON body and rules. */
@Documented
@Constraint(validatedBy = EndpointResponseValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidEndpointResponse {

  String message() default "invalid endpoint response";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
