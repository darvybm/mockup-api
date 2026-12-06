package com.darvybm.mockupapi.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * The annotated string must be a URL path template such as {@code /orders/{orderId}/items}: it
 * starts with a slash, contains only URL-safe segments or {@code {param}} placeholders, has no
 * empty segments, no trailing slash and no repeated parameter names.
 */
@Documented
@Constraint(validatedBy = PathTemplateValidator.class)
@Target({ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT})
@Retention(RetentionPolicy.RUNTIME)
public @interface ValidPathTemplate {

  String message() default "must be a valid path template, e.g. /orders/{orderId}/items";

  Class<?>[] groups() default {};

  Class<? extends Payload>[] payload() default {};
}
