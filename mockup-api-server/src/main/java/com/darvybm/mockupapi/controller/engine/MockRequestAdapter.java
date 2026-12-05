package com.darvybm.mockupapi.controller.engine;

import com.darvybm.mockupapi.engine.EngineResponse;
import com.darvybm.mockupapi.engine.IncomingRequest;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriComponentsBuilder;
import org.springframework.web.util.UriUtils;

/** Converts between the servlet API and the engine's request and response types. */
@Component
public class MockRequestAdapter {

  static final String PREFIX = "/m/";

  /** The target of a mock API call: {@code /m/{publicId}/{path}}. */
  public record Target(String publicId, String path) {}

  /** Splits the request URI into public id and relative path, if it targets a mock API. */
  public Optional<Target> target(HttpServletRequest request) {
    String uri = request.getRequestURI().substring(request.getContextPath().length());
    if (!uri.startsWith(PREFIX) || uri.length() == PREFIX.length()) {
      return Optional.empty();
    }
    String rest = uri.substring(PREFIX.length());
    int slash = rest.indexOf('/');
    return slash < 0
        ? Optional.of(new Target(rest, "/"))
        : Optional.of(new Target(rest.substring(0, slash), rest.substring(slash)));
  }

  public IncomingRequest toIncoming(HttpServletRequest request, String path, byte[] body) {
    return new IncomingRequest(
        request.getMethod().toUpperCase(),
        path,
        headers(request),
        query(request.getQueryString()),
        body.length == 0 ? null : new String(body, StandardCharsets.UTF_8));
  }

  public ResponseEntity<byte[]> toEntity(EngineResponse response) {
    return ResponseEntity.status(response.status())
        .headers(response.headers())
        .body(response.body());
  }

  public void write(EngineResponse response, HttpServletResponse servletResponse)
      throws IOException {
    servletResponse.setStatus(response.status());
    response
        .headers()
        .forEach((name, values) -> values.forEach(v -> servletResponse.addHeader(name, v)));
    servletResponse.getOutputStream().write(response.body());
  }

  private static HttpHeaders headers(HttpServletRequest request) {
    HttpHeaders headers = new HttpHeaders();
    for (String name : Collections.list(request.getHeaderNames())) {
      headers.addAll(name, Collections.list(request.getHeaders(name)));
    }
    return headers;
  }

  /** Parses the raw query string; avoids getParameterMap(), which would consume form bodies. */
  private static Map<String, List<String>> query(String queryString) {
    if (queryString == null || queryString.isEmpty()) {
      return Map.of();
    }
    Map<String, List<String>> decoded = new LinkedHashMap<>();
    UriComponentsBuilder.newInstance()
        .query(queryString)
        .build()
        .getQueryParams()
        .forEach((name, values) ->
            decoded.put(
                UriUtils.decode(name, StandardCharsets.UTF_8),
                values.stream()
                    .map(v -> v == null ? "" : UriUtils.decode(v, StandardCharsets.UTF_8))
                    .toList()));
    return decoded;
  }
}
