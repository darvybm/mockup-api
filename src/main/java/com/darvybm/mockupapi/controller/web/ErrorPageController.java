package com.darvybm.mockupapi.controller.web;

import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.webmvc.error.ErrorController;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;

/** Renders a dedicated error page for the most common HTTP error statuses. */
@Controller
public class ErrorPageController implements ErrorController {

  @RequestMapping("/error")
  public String handleError(HttpServletRequest request) {
    Object status = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
    int statusCode = status instanceof Integer code ? code : 500;
    return switch (statusCode) {
      case 400, 401, 403, 404, 500 -> "error/" + statusCode;
      default -> "error/error";
    };
  }
}
