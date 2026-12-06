package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.entity.MockEndpoint;
import java.nio.charset.StandardCharsets;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriUtils;

/**
 * Matches a request against path templates such as {@code /books/{id}}. When several templates
 * match, the most specific wins: at the first differing segment, a literal beats a parameter, so
 * {@code /books/featured} is preferred over {@code /books/{id}}.
 */
@Component
public class RouteMatcher {

  public RouteMatch match(List<MockEndpoint> endpoints, String method, String path) {
    List<String> requestSegments = segments(path, true);

    List<Candidate> candidates =
        endpoints.stream()
            .map(endpoint -> matchTemplate(endpoint, requestSegments))
            .flatMap(Optional::stream)
            .toList();
    if (candidates.isEmpty()) {
      return new RouteMatch.NotFound();
    }

    String effectiveMethod = "HEAD".equals(method) ? "GET" : method;
    return candidates.stream()
        .filter(candidate -> candidate.endpoint().getMethod().name().equals(effectiveMethod))
        .min(Comparator.comparing(Candidate::specificity))
        .<RouteMatch>map(best -> new RouteMatch.Matched(best.endpoint(), best.pathParams()))
        .orElseGet(() -> new RouteMatch.MethodNotAllowed(allowedMethods(candidates)));
  }

  private static Optional<Candidate> matchTemplate(
      MockEndpoint endpoint, List<String> requestSegments) {
    List<String> templateSegments = segments(endpoint.getPathTemplate(), false);
    if (templateSegments.size() != requestSegments.size()) {
      return Optional.empty();
    }

    Map<String, String> params = new LinkedHashMap<>();
    StringBuilder specificity = new StringBuilder();
    for (int i = 0; i < templateSegments.size(); i++) {
      String template = templateSegments.get(i);
      String actual = requestSegments.get(i);
      if (isParameter(template)) {
        if (actual.isEmpty()) {
          return Optional.empty();
        }
        params.put(template.substring(1, template.length() - 1), actual);
        specificity.append('1');
      } else if (template.equals(actual)) {
        specificity.append('0');
      } else {
        return Optional.empty();
      }
    }
    return Optional.of(new Candidate(endpoint, params, specificity.toString()));
  }

  private static Set<String> allowedMethods(List<Candidate> candidates) {
    Set<String> methods = new TreeSet<>();
    candidates.forEach(candidate -> methods.add(candidate.endpoint().getMethod().name()));
    if (methods.contains("GET")) {
      methods.add("HEAD");
    }
    return methods;
  }

  /** Splits a path into segments, ignoring a trailing slash; request segments are URL-decoded. */
  private static List<String> segments(String path, boolean decode) {
    String trimmed = path.startsWith("/") ? path.substring(1) : path;
    if (trimmed.endsWith("/")) {
      trimmed = trimmed.substring(0, trimmed.length() - 1);
    }
    if (trimmed.isEmpty()) {
      return List.of();
    }
    return List.of(trimmed.split("/", -1)).stream()
        .map(segment -> decode ? UriUtils.decode(segment, StandardCharsets.UTF_8) : segment)
        .toList();
  }

  private static boolean isParameter(String segment) {
    return segment.startsWith("{") && segment.endsWith("}");
  }

  private record Candidate(
      MockEndpoint endpoint, Map<String, String> pathParams, String specificity) {}
}
