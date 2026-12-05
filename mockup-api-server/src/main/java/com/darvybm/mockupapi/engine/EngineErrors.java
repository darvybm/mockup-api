package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.exception.ProblemDetails;
import com.darvybm.mockupapi.model.enums.ErrorFormat;
import java.util.LinkedHashMap;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Builds the error responses of mock APIs in the format chosen in the project contract: RFC 9457
 * problem details or a simple {@code {status, error, message}} object.
 */
@Component
@RequiredArgsConstructor
public class EngineErrors {

  private final JsonMapper jsonMapper;

  public EngineResponse error(
      int status, String message, ErrorFormat format, String instance, HttpHeaders extraHeaders) {
    HttpStatusCode statusCode = HttpStatusCode.valueOf(status);
    Map<String, Object> body = new LinkedHashMap<>();
    HttpHeaders headers = new HttpHeaders();
    headers.addAll(extraHeaders);

    if (format == ErrorFormat.SIMPLE) {
      body.put("status", status);
      body.put("error", ProblemDetails.titleFor(statusCode));
      body.put("message", message);
      headers.setContentType(MediaType.APPLICATION_JSON);
    } else {
      body.put("type", ProblemDetails.typeUri(ProblemDetails.typeFor(statusCode)).toString());
      body.put("title", ProblemDetails.titleFor(statusCode));
      body.put("status", status);
      body.put("detail", message);
      body.put("instance", instance);
      headers.setContentType(MediaType.APPLICATION_PROBLEM_JSON);
    }
    return new EngineResponse(status, headers, jsonMapper.writeValueAsBytes(body));
  }

  public EngineResponse error(int status, String message, ErrorFormat format, String instance) {
    return error(status, message, format, instance, new HttpHeaders());
  }
}
