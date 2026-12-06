package com.darvybm.mockupapi.engine;

import static com.darvybm.mockupapi.engine.EngineTestData.endpoint;
import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import java.util.List;
import org.junit.jupiter.api.Test;

class RouteMatcherTest {

  private final RouteMatcher matcher = new RouteMatcher();

  private final MockEndpoint byId = endpoint(HttpMethod.GET, "/books/{id}");
  private final MockEndpoint featured = endpoint(HttpMethod.GET, "/books/featured");
  private final MockEndpoint reviews = endpoint(HttpMethod.GET, "/books/{id}/reviews");
  private final MockEndpoint create = endpoint(HttpMethod.POST, "/books");
  private final List<MockEndpoint> endpoints = List.of(byId, featured, reviews, create);

  private RouteMatch.Matched matched(String method, String path) {
    RouteMatch match = matcher.match(endpoints, method, path);
    assertThat(match).isInstanceOf(RouteMatch.Matched.class);
    return (RouteMatch.Matched) match;
  }

  @Test
  void literalSegmentBeatsParameter() {
    assertThat(matched("GET", "/books/featured").endpoint()).isSameAs(featured);
  }

  @Test
  void extractsAndDecodesPathParameters() {
    RouteMatch.Matched match = matched("GET", "/books/el%20nombre/reviews");

    assertThat(match.endpoint()).isSameAs(reviews);
    assertThat(match.pathParams()).containsEntry("id", "el nombre");
  }

  @Test
  void ignoresTrailingSlash() {
    assertThat(matched("GET", "/books/42/").endpoint()).isSameAs(byId);
  }

  @Test
  void headMatchesGetEndpoints() {
    assertThat(matched("HEAD", "/books/42").endpoint()).isSameAs(byId);
  }

  @Test
  void reportsAllowedMethodsWhenOnlyTheMethodDiffers() {
    RouteMatch match = matcher.match(endpoints, "DELETE", "/books/42");

    assertThat(match)
        .isInstanceOfSatisfying(
            RouteMatch.MethodNotAllowed.class,
            notAllowed -> assertThat(notAllowed.allowedMethods()).containsExactly("GET", "HEAD"));
  }

  @Test
  void reportsNotFoundForUnknownPaths() {
    assertThat(matcher.match(endpoints, "GET", "/authors")).isInstanceOf(RouteMatch.NotFound.class);
    assertThat(matcher.match(endpoints, "GET", "/books/42/reviews/7"))
        .isInstanceOf(RouteMatch.NotFound.class);
  }

  @Test
  void parametersNeverMatchEmptySegments() {
    assertThat(matcher.match(endpoints, "GET", "/books//reviews"))
        .isInstanceOf(RouteMatch.NotFound.class);
  }

  @Test
  void matchesRootPath() {
    MockEndpoint root = endpoint(HttpMethod.GET, "/");

    RouteMatch match = matcher.match(List.of(root), "GET", "/");

    assertThat(match).isInstanceOf(RouteMatch.Matched.class);
  }
}
