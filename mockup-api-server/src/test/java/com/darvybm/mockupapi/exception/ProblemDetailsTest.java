package com.darvybm.mockupapi.exception;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

class ProblemDetailsTest {

  @Test
  void derivesTypeAndTitleFromStatus() {
    assertThat(ProblemDetails.typeFor(HttpStatus.METHOD_NOT_ALLOWED))
        .isEqualTo("method-not-allowed");
    assertThat(ProblemDetails.typeFor(HttpStatus.UNSUPPORTED_MEDIA_TYPE))
        .isEqualTo("unsupported-media-type");
    assertThat(ProblemDetails.titleFor(HttpStatus.NOT_FOUND)).isEqualTo("Not Found");
  }

  @Test
  void handlesUnknownStatusCodes() {
    assertThat(ProblemDetails.typeFor(HttpStatusCode.valueOf(599))).isEqualTo("http-599");
    assertThat(ProblemDetails.titleFor(HttpStatusCode.valueOf(599))).isEqualTo("HTTP 599");
  }

  @Test
  void validationDetailUsesSingularForOneField() {
    var problem =
        ProblemDetails.validation(java.util.List.of(new InvalidField("name", "must not be blank")));

    assertThat(problem.getDetail()).isEqualTo("The request contains 1 invalid field");
    assertThat(problem.getProperties()).containsKey("errors");
  }
}
