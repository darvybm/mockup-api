package com.darvybm.mockupapi.exception;

import jakarta.validation.ConstraintViolationException;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.jspecify.annotations.Nullable;
import org.springframework.context.MessageSourceResolvable;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DatabindException;

/**
 * Turns every exception raised by REST controllers into an RFC 9457 problem detail. Standard Spring
 * MVC exceptions are handled by the parent class; this class adds domain, validation, persistence
 * and security cases, and never exposes internal messages for unexpected errors.
 */
@Slf4j
@RestControllerAdvice(basePackages = "com.darvybm.mockupapi.controller.api")
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {

  @ExceptionHandler(ApplicationException.class)
  ResponseEntity<Object> handleApplicationException(ApplicationException ex, WebRequest request) {
    ProblemDetail problem =
        ProblemDetails.create(ex.getStatus(), ex.getType(), ex.getTitle(), ex.getMessage());
    return handleExceptionInternal(ex, problem, new HttpHeaders(), ex.getStatus(), request);
  }

  @ExceptionHandler(ConstraintViolationException.class)
  ResponseEntity<Object> handleConstraintViolation(
      ConstraintViolationException ex, WebRequest request) {
    List<InvalidField> errors =
        ex.getConstraintViolations().stream()
            .map(v -> new InvalidField(v.getPropertyPath().toString(), v.getMessage()))
            .sorted((a, b) -> a.field().compareTo(b.field()))
            .toList();
    return handleExceptionInternal(
        ex, ProblemDetails.validation(errors), new HttpHeaders(), HttpStatus.BAD_REQUEST, request);
  }

  @ExceptionHandler(OptimisticLockingFailureException.class)
  ResponseEntity<Object> handleOptimisticLocking(
      OptimisticLockingFailureException ex, WebRequest request) {
    ProblemDetail problem =
        ProblemDetails.create(
            HttpStatus.CONFLICT,
            "concurrent-modification",
            "Concurrent modification",
            "The resource was modified by another request. Reload it and try again");
    return handleExceptionInternal(ex, problem, new HttpHeaders(), HttpStatus.CONFLICT, request);
  }

  @ExceptionHandler(DataIntegrityViolationException.class)
  ResponseEntity<Object> handleDataIntegrity(
      DataIntegrityViolationException ex, WebRequest request) {
    log.warn("Data integrity violation: {}", ex.getMostSpecificCause().getMessage());
    ProblemDetail problem =
        ProblemDetails.create(
            HttpStatus.CONFLICT,
            "data-conflict",
            "Data conflict",
            "The request conflicts with existing data");
    return handleExceptionInternal(ex, problem, new HttpHeaders(), HttpStatus.CONFLICT, request);
  }

  /** E.g. a session whose user was deleted meanwhile. */
  @ExceptionHandler(AuthenticationException.class)
  ResponseEntity<Object> handleAuthentication(AuthenticationException ex, WebRequest request) {
    ProblemDetail problem =
        ProblemDetails.create(
            HttpStatus.UNAUTHORIZED,
            "unauthorized",
            "Unauthorized",
            "Authentication is required to access this resource");
    return handleExceptionInternal(
        ex, problem, new HttpHeaders(), HttpStatus.UNAUTHORIZED, request);
  }

  @ExceptionHandler(AccessDeniedException.class)
  ResponseEntity<Object> handleAccessDenied(AccessDeniedException ex, WebRequest request) {
    ProblemDetail problem =
        ProblemDetails.create(
            HttpStatus.FORBIDDEN,
            "access-denied",
            "Access denied",
            "You do not have permission to perform this action");
    return handleExceptionInternal(ex, problem, new HttpHeaders(), HttpStatus.FORBIDDEN, request);
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<Object> handleUnexpected(Exception ex, WebRequest request) {
    String traceId = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    log.error("Unexpected error [traceId={}] on {}", traceId, requestPath(request), ex);
    ProblemDetail problem =
        ProblemDetails.create(
            HttpStatus.INTERNAL_SERVER_ERROR,
            ProblemDetails.INTERNAL_ERROR_TYPE,
            "Internal server error",
            "An unexpected error occurred");
    problem.setProperty("traceId", traceId);
    return handleExceptionInternal(
        ex, problem, new HttpHeaders(), HttpStatus.INTERNAL_SERVER_ERROR, request);
  }

  @Override
  protected ResponseEntity<Object> handleMethodArgumentNotValid(
      MethodArgumentNotValidException ex,
      HttpHeaders headers,
      HttpStatusCode status,
      WebRequest request) {
    List<InvalidField> errors = new ArrayList<>();
    ex.getBindingResult()
        .getFieldErrors()
        .forEach(e -> errors.add(new InvalidField(e.getField(), e.getDefaultMessage())));
    ex.getBindingResult()
        .getGlobalErrors()
        .forEach(e -> errors.add(new InvalidField(e.getObjectName(), e.getDefaultMessage())));
    return handleExceptionInternal(ex, ProblemDetails.validation(errors), headers, status, request);
  }

  @Override
  protected ResponseEntity<Object> handleHandlerMethodValidationException(
      HandlerMethodValidationException ex,
      HttpHeaders headers,
      HttpStatusCode status,
      WebRequest request) {
    List<InvalidField> errors = new ArrayList<>();
    ex.getParameterValidationResults()
        .forEach(result -> {
          String parameter = result.getMethodParameter().getParameterName();
          for (MessageSourceResolvable error : result.getResolvableErrors()) {
            String field =
                error instanceof FieldError fieldError
                    ? parameter + "." + fieldError.getField()
                    : parameter;
            errors.add(new InvalidField(field, error.getDefaultMessage()));
          }
        });
    return handleExceptionInternal(
        ex, ProblemDetails.validation(errors), headers, HttpStatus.BAD_REQUEST, request);
  }

  @Override
  protected ResponseEntity<Object> handleHttpMessageNotReadable(
      HttpMessageNotReadableException ex,
      HttpHeaders headers,
      HttpStatusCode status,
      WebRequest request) {
    String field = fieldPath(ex.getMostSpecificCause());
    ProblemDetail problem =
        field == null
            ? ProblemDetails.create(
                status,
                "malformed-request",
                "Malformed request",
                "The request body is missing or is not valid JSON")
            : ProblemDetails.validation(
                List.of(new InvalidField(field, "has an invalid value or type")));
    return handleExceptionInternal(ex, problem, headers, status, request);
  }

  /**
   * Path of the JSON field that could not be read, e.g. {@code responses[0].statusCode}, without
   * exposing parser messages that mention internal class names.
   */
  private static String fieldPath(Throwable cause) {
    if (!(cause instanceof DatabindException databind) || databind.getPath().isEmpty()) {
      return null;
    }
    StringBuilder path = new StringBuilder();
    for (JacksonException.Reference reference : databind.getPath()) {
      if (reference.getPropertyName() != null) {
        path.append(path.isEmpty() ? "" : ".").append(reference.getPropertyName());
      } else if (reference.getIndex() >= 0) {
        path.append('[').append(reference.getIndex()).append(']');
      }
    }
    return path.isEmpty() ? null : path.toString();
  }

  /** Completes every problem detail with a type URI and the request path as instance. */
  @Override
  protected ResponseEntity<Object> handleExceptionInternal(
      Exception ex,
      @Nullable Object body,
      HttpHeaders headers,
      HttpStatusCode statusCode,
      WebRequest request) {
    if (body == null && ex instanceof ErrorResponse errorResponse) {
      // Standard Spring MVC exceptions carry their own body; build it here so it gets enriched too.
      body = errorResponse.updateAndGetBody(getMessageSource(), LocaleContextHolder.getLocale());
    }
    if (body instanceof ProblemDetail problem) {
      if (problem.getType() == null || "about:blank".equals(problem.getType().toString())) {
        problem.setType(ProblemDetails.typeUri(ProblemDetails.typeFor(statusCode)));
      }
      if (problem.getInstance() == null) {
        problem.setInstance(URI.create(requestPath(request)));
      }
    }
    if (statusCode.is4xxClientError()) {
      log.debug(
          "Client error {} on {}: {}", statusCode.value(), requestPath(request), ex.getMessage());
    }
    return super.handleExceptionInternal(ex, body, headers, statusCode, request);
  }

  private static String requestPath(WebRequest request) {
    return request instanceof ServletWebRequest servlet
        ? servlet.getRequest().getRequestURI()
        : request.getDescription(false);
  }
}
