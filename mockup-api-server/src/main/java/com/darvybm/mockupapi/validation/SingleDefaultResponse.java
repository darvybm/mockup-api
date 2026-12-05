package com.darvybm.mockupapi.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Checks that an endpoint defines exactly one default response. */
@Documented
@Constraint(validatedBy = SingleDefaultResponseValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface SingleDefaultResponse {

  String message() default "must have exactly one default response";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
