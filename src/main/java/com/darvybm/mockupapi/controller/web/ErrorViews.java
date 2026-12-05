package com.darvybm.mockupapi.controller.web;

import java.util.Set;

/** Maps HTTP statuses to the Thymeleaf error templates. */
public final class ErrorViews {

  private static final Set<Integer> DEDICATED_PAGES = Set.of(400, 401, 403, 404, 500);

  private ErrorViews() {}

  public static String forStatus(int status) {
    return DEDICATED_PAGES.contains(status) ? "error/" + status : "error/error";
  }
}
