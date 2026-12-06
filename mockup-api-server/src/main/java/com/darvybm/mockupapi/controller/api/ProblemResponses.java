package com.darvybm.mockupapi.controller.api;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * Error statuses an API operation can return, documented in OpenAPI as RFC 9457 problem details.
 * 401 is added to every operation automatically.
 */
@Documented
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
public @interface ProblemResponses {

  int[] value();
}
