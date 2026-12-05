package com.darvybm.mockupapi.controller.engine;

import com.darvybm.mockupapi.engine.EngineErrors;
import com.darvybm.mockupapi.engine.MockEngine;
import com.darvybm.mockupapi.model.enums.ErrorFormat;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Public entry point of mock APIs: {@code /m/{publicId}/...} with any HTTP method. */
@Slf4j
@RestController
@RequiredArgsConstructor
public class MockEngineController {

  static final int MAX_BODY_BYTES = 1024 * 1024;

  private final MockEngine engine;
  private final EngineErrors errors;
  private final MockRequestAdapter adapter;

  @RequestMapping({"/m/{publicId}", "/m/{publicId}/**"})
  public ResponseEntity<byte[]> handle(HttpServletRequest request) throws IOException {
    MockRequestAdapter.Target target = adapter.target(request).orElseThrow();
    byte[] body = request.getInputStream().readNBytes(MAX_BODY_BYTES + 1);
    if (body.length > MAX_BODY_BYTES) {
      return adapter.toEntity(
          errors.error(
              413,
              "The request body exceeds the limit of 1 MB",
              ErrorFormat.PROBLEM_DETAILS,
              request.getRequestURI()));
    }
    return adapter.toEntity(
        engine.handle(target.publicId(), adapter.toIncoming(request, target.path(), body)));
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<byte[]> handleUnexpected(Exception ex, HttpServletRequest request) {
    String traceId = UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    log.error("Unexpected engine error [traceId={}] on {}", traceId, request.getRequestURI(), ex);
    return adapter.toEntity(
        errors.error(
            500,
            "An unexpected error occurred (trace id " + traceId + ")",
            ErrorFormat.PROBLEM_DETAILS,
            request.getRequestURI()));
  }
}
