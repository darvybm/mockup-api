package com.darvybm.mockupapi.exception;

import com.darvybm.mockupapi.controller.web.ErrorViews;
import jakarta.servlet.http.HttpServletResponse;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.servlet.ModelAndView;

/**
 * Renders an error page for exceptions raised by server-rendered controllers, so users never see a
 * stack trace. Expected errors show their message; unexpected ones show a generic page.
 */
@Slf4j
@ControllerAdvice(basePackages = "com.darvybm.mockupapi.controller.web")
public class WebExceptionHandler {

  @ExceptionHandler(ApplicationException.class)
  ModelAndView handleApplicationException(ApplicationException ex, HttpServletResponse response) {
    return errorPage(ex.getStatus().value(), ex.getMessage(), response);
  }

  @ExceptionHandler(AccessDeniedException.class)
  ModelAndView handleAccessDenied(AccessDeniedException ex, HttpServletResponse response) {
    return errorPage(HttpStatus.FORBIDDEN.value(), null, response);
  }

  @ExceptionHandler(Exception.class)
  ModelAndView handleOther(Exception ex, HttpServletResponse response) {
    if (ex instanceof ErrorResponse errorResponse) {
      return errorPage(errorResponse.getStatusCode().value(), null, response);
    }
    log.error("Unexpected error while rendering a page", ex);
    return errorPage(HttpStatus.INTERNAL_SERVER_ERROR.value(), null, response);
  }

  private static ModelAndView errorPage(int status, String message, HttpServletResponse response) {
    response.setStatus(status);
    ModelAndView page = new ModelAndView(ErrorViews.forStatus(status));
    page.addObject("status", status);
    if (message != null) {
      page.addObject("message", message);
    }
    return page;
  }
}
