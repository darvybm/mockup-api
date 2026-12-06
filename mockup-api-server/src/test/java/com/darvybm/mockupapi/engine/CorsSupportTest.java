package com.darvybm.mockupapi.engine;

import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.engine.Resolution.ProjectContext;
import com.darvybm.mockupapi.model.enums.ErrorFormat;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;

class CorsSupportTest {

  private final CorsSupport cors = new CorsSupport();

  private static ProjectContext project(boolean enabled, List<String> origins) {
    return new ProjectContext(UUID.randomUUID(), ErrorFormat.PROBLEM_DETAILS, enabled, origins);
  }

  private static HttpHeaders origin(String origin) {
    HttpHeaders headers = new HttpHeaders();
    headers.setOrigin(origin);
    return headers;
  }

  @Test
  void allowsAnyOriginWhenListIsEmpty() {
    HttpHeaders response = new HttpHeaders();

    cors.apply(project(true, List.of()), origin("https://app.example.com"), response);

    assertThat(response.getAccessControlAllowOrigin()).isEqualTo("https://app.example.com");
    assertThat(response.getVary()).contains(HttpHeaders.ORIGIN);
  }

  @Test
  void rejectsOriginsOutsideTheList() {
    HttpHeaders response = new HttpHeaders();

    cors.apply(
        project(true, List.of("https://app.example.com")),
        origin("https://evil.example"),
        response);

    assertThat(response.getAccessControlAllowOrigin()).isNull();
  }

  @Test
  void addsNothingWhenCorsIsDisabled() {
    HttpHeaders response = new HttpHeaders();

    cors.apply(project(false, List.of()), origin("https://app.example.com"), response);

    assertThat(response.getAccessControlAllowOrigin()).isNull();
  }

  @Test
  void preflightEchoesRequestedHeadersAndListsMethods() {
    HttpHeaders request = origin("https://app.example.com");
    request.set(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "Authorization, Content-Type");

    HttpHeaders response = cors.preflight(project(true, List.of()), request, Set.of("GET"));

    assertThat(response.getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS)).isEqualTo("GET");
    assertThat(response.getFirst(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS))
        .isEqualTo("Authorization, Content-Type");
    assertThat(response.getAccessControlMaxAge())
        .isEqualTo(CorsSupport.PREFLIGHT_MAX_AGE.toSeconds());
  }
}
