package com.darvybm.mockupapi.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Checks that a rule has the value, regex or JSON path its operator and source require. */
@Documented
@Constraint(validatedBy = ResponseRuleValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidResponseRule {

  String message() default "invalid response rule";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
