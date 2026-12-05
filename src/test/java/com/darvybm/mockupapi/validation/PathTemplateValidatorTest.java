package com.darvybm.mockupapi.validation;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class PathTemplateValidatorTest {

  private final PathTemplateValidator validator = new PathTemplateValidator();

  @ParameterizedTest
  @ValueSource(strings = {"/", "/users", "/users/{id}", "/orders/{orderId}/items", "/v1.0/a-b_c~d"})
  void acceptsValidTemplates(String template) {
    assertThat(validator.isValid(template, null)).isTrue();
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "",
        "users",
        "/users/",
        "//users",
        "/users//{id}",
        "/a b",
        "/users/{id}/{id}",
        "/{1id}",
        "/users/{id",
        "/users/id}",
        "/users?active=true"
      })
  void rejectsInvalidTemplates(String template) {
    assertThat(validator.isValid(template, null)).isFalse();
  }

  @org.junit.jupiter.api.Test
  void rejectsTooManySegments() {
    String template = "/s".repeat(PathTemplateValidator.MAX_SEGMENTS + 1);
    assertThat(validator.isValid(template, null)).isFalse();
  }
}
