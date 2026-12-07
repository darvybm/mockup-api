package com.darvybm.mockupapi.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Checks that an endpoint with its own authentication names a scheme. */
@Documented
@Constraint(validatedBy = EndpointAuthValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidEndpointAuth {

  String message() default "invalid endpoint authentication";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
