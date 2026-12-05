package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.exception.ProblemDetails;
import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Renders container-level errors on {@code /api/} paths (e.g. unknown routes) as problem details.
 */
@RestController
public class ApiErrorController {

  @RequestMapping("/error/api")
  public ResponseEntity<ProblemDetail> handleError(HttpServletRequest request) {
    Object code = request.getAttribute(RequestDispatcher.ERROR_STATUS_CODE);
    HttpStatus status =
        code instanceof Integer value && HttpStatus.resolve(value) != null
            ? HttpStatus.valueOf(value)
            : HttpStatus.INTERNAL_SERVER_ERROR;
    String detail =
        status == HttpStatus.NOT_FOUND
            ? "No API route matches this path"
            : status.is5xxServerError() ? "An unexpected error occurred" : status.getReasonPhrase();

    ProblemDetail problem =
        ProblemDetails.create(
            status, ProblemDetails.typeFor(status), ProblemDetails.titleFor(status), detail);
    if (request.getAttribute(RequestDispatcher.ERROR_REQUEST_URI) instanceof String path) {
      problem.setInstance(URI.create(path));
    }
    return ResponseEntity.status(status)
        .contentType(MediaType.APPLICATION_PROBLEM_JSON)
        .body(problem);
  }
}
