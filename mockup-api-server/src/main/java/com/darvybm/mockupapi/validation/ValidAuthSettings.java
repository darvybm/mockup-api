package com.darvybm.mockupapi.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** Checks that the fields required by the selected authentication type are present and valid. */
@Documented
@Constraint(validatedBy = AuthSettingsValidator.class)
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidAuthSettings {

  String message() default "invalid authentication settings";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
