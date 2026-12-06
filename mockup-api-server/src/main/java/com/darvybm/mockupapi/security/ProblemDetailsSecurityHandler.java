package com.darvybm.mockupapi.security;

import com.darvybm.mockupapi.exception.ProblemDetails;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Writes security rejections on the API as RFC 9457 problem details instead of redirecting to the
 * login page: 401 without a session, 403 without permission or with an invalid CSRF token.
 */
@Component
@RequiredArgsConstructor
public class ProblemDetailsSecurityHandler
    implements AuthenticationEntryPoint, AccessDeniedHandler {

  private final JsonMapper jsonMapper;

  @Override
  public void commence(
      HttpServletRequest request,
      HttpServletResponse response,
      AuthenticationException authException)
      throws IOException {
    write(
        request,
        response,
        ProblemDetails.create(
            HttpStatus.UNAUTHORIZED,
            "unauthorized",
            "Unauthorized",
            "Authentication is required to access this resource"));
  }

  @Override
  public void handle(
      HttpServletRequest request,
      HttpServletResponse response,
      AccessDeniedException accessDeniedException)
      throws IOException {
    ProblemDetail problem =
        accessDeniedException instanceof CsrfException
            ? ProblemDetails.create(
                HttpStatus.FORBIDDEN,
                "invalid-csrf-token",
                "Invalid CSRF token",
                "The request is missing a valid CSRF token")
            : ProblemDetails.create(
                HttpStatus.FORBIDDEN,
                "access-denied",
                "Access denied",
                "You do not have permission to perform this action");
    write(request, response, problem);
  }

  private void write(
      HttpServletRequest request, HttpServletResponse response, ProblemDetail problem)
      throws IOException {
    problem.setInstance(URI.create(request.getRequestURI()));
    response.setStatus(problem.getStatus());
    response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
    jsonMapper.writeValue(response.getOutputStream(), problem);
  }
}
