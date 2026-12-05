package com.darvybm.mockupapi.controller.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.exception.ProblemDetails;
import jakarta.servlet.RequestDispatcher;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;

class ApiErrorControllerTest {

  private final ApiErrorController controller = new ApiErrorController();

  private static MockHttpServletRequest errorRequest(Integer status, String uri) {
    MockHttpServletRequest request = new MockHttpServletRequest("GET", "/error/api");
    request.setAttribute(RequestDispatcher.ERROR_STATUS_CODE, status);
    request.setAttribute(RequestDispatcher.ERROR_REQUEST_URI, uri);
    return request;
  }

  @Test
  void unknownRouteIsNotFoundProblem() {
    ResponseEntity<ProblemDetail> response =
        controller.handleError(errorRequest(404, "/api/unknown"));

    assertThat(response.getStatusCode().value()).isEqualTo(404);
    assertThat(response.getHeaders().getContentType())
        .isEqualTo(MediaType.APPLICATION_PROBLEM_JSON);
    ProblemDetail problem = response.getBody();
    assertThat(problem).isNotNull();
    assertThat(problem.getType()).isEqualTo(ProblemDetails.typeUri("not-found"));
    assertThat(problem.getDetail()).isEqualTo("No API route matches this path");
    assertThat(problem.getInstance()).hasToString("/api/unknown");
  }

  @Test
  void methodNotAllowedIsReported() {
    ResponseEntity<ProblemDetail> response =
        controller.handleError(errorRequest(405, "/api/projects"));

    assertThat(response.getStatusCode().value()).isEqualTo(405);
    assertThat(response.getBody().getType())
        .isEqualTo(ProblemDetails.typeUri("method-not-allowed"));
  }

  @Test
  void missingStatusDefaultsToInternalErrorWithoutDetails() {
    ResponseEntity<ProblemDetail> response = controller.handleError(errorRequest(null, "/api/x"));

    assertThat(response.getStatusCode().value()).isEqualTo(500);
    assertThat(response.getBody().getDetail()).isEqualTo("An unexpected error occurred");
  }
}
