package com.darvybm.mockupapi.controller.web;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;

/**
 * Handles errors that escape the controllers, such as unknown routes. Requests under {@code /api/}
 * are forwarded to a JSON problem detail; everything else renders an error page.
 */
@Controller
public class ErrorPageController implements ErrorController {

  @RequestMapping("/error")
  public String handleError(HttpServletRequest request) {
    Object uri = request.getAttribute(RequestDispatcher.ERROR_REQUEST_URI);
    if (uri instanceof String path && path.startsWith("/api/")) {
      return "forward:/error/api";
    }
    Object status = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
    return ErrorViews.forStatus(status instanceof Integer code ? code : 500);
  }
}
