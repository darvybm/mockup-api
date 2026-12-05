package com.darvybm.mockupapi.exception;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasLength;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.lang.reflect.Constructor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class ApiExceptionHandlerTest {

  private static final String TYPE_BASE = ProblemDetails.TYPE_BASE_URI;

  private MockMvc mockMvc;

  @BeforeEach
  void setUp() throws Exception {
    Class<?> controllerClass =
        Class.forName("com.darvybm.mockupapi.controller.api.ErrorTestController");
    Constructor<?> constructor = controllerClass.getDeclaredConstructor();
    constructor.setAccessible(true);
    mockMvc =
        MockMvcBuilders.standaloneSetup(constructor.newInstance())
            .setControllerAdvice(new ApiExceptionHandler())
            .build();
  }

  private ResultActions expectProblem(ResultActions result, int status, String type, String path)
      throws Exception {
    return result
        .andExpect(status().is(status))
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
        .andExpect(jsonPath("$.status").value(status))
        .andExpect(jsonPath("$.type").value(TYPE_BASE + type))
        .andExpect(jsonPath("$.instance").value(path));
  }

  @Test
  void validationErrorsListEveryInvalidField() throws Exception {
    var result =
        mockMvc.perform(
            post("/api/test/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\": \"\", \"count\": 50}"));

    expectProblem(result, 400, "validation-error", "/api/test/validate")
        .andExpect(jsonPath("$.title").value("Validation failed"))
        .andExpect(jsonPath("$.detail").value("The request contains 2 invalid fields"))
        .andExpect(jsonPath("$.errors[*].field", containsInAnyOrder("name", "count")));
  }

  @Test
  void malformedJsonIsReportedAsBadRequest() throws Exception {
    var result =
        mockMvc.perform(
            post("/api/test/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{ not json"));

    expectProblem(result, 400, "malformed-request", "/api/test/validate")
        .andExpect(jsonPath("$.detail").value("The request body is missing or is not valid JSON"));
  }

  @Test
  void invalidPathVariableTypeIsBadRequest() throws Exception {
    expectProblem(
        mockMvc.perform(get("/api/test/items/not-a-uuid")),
        400,
        "bad-request",
        "/api/test/items/not-a-uuid");
  }

  @Test
  void missingRequestParameterIsBadRequest() throws Exception {
    expectProblem(mockMvc.perform(get("/api/test/search")), 400, "bad-request", "/api/test/search");
  }

  @Test
  void notFoundUsesDomainMessage() throws Exception {
    expectProblem(
            mockMvc.perform(get("/api/test/not-found")),
            404,
            "resource-not-found",
            "/api/test/not-found")
        .andExpect(jsonPath("$.title").value("Resource not found"))
        .andExpect(
            jsonPath("$.detail")
                .value("Project 3f2a1c9e-0000-4000-8000-000000000001 was not found"));
  }

  @Test
  void conflictUsesDomainMessage() throws Exception {
    expectProblem(mockMvc.perform(get("/api/test/conflict")), 409, "conflict", "/api/test/conflict")
        .andExpect(jsonPath("$.detail").value("A project named 'Bookstore' already exists"));
  }

  @Test
  void businessRuleIsUnprocessable() throws Exception {
    expectProblem(
            mockMvc.perform(get("/api/test/business-rule")),
            422,
            "business-rule-violation",
            "/api/test/business-rule")
        .andExpect(jsonPath("$.detail").value("The last administrator cannot be deleted"));
  }

  @Test
  void optimisticLockingIsConflict() throws Exception {
    expectProblem(
        mockMvc.perform(get("/api/test/locking")),
        409,
        "concurrent-modification",
        "/api/test/locking");
  }

  @Test
  void dataIntegrityViolationHidesDatabaseDetails() throws Exception {
    expectProblem(
            mockMvc.perform(get("/api/test/integrity")),
            409,
            "data-conflict",
            "/api/test/integrity")
        .andExpect(content().string(not(containsString("UK_SECRET_DETAIL"))));
  }

  @Test
  void accessDeniedIsForbidden() throws Exception {
    expectProblem(
            mockMvc.perform(get("/api/test/denied")), 403, "access-denied", "/api/test/denied")
        .andExpect(content().string(not(containsString("internal policy name"))));
  }

  @Test
  void unexpectedErrorHidesInternalsAndReturnsTraceId() throws Exception {
    expectProblem(
            mockMvc.perform(get("/api/test/unexpected")),
            500,
            ProblemDetails.INTERNAL_ERROR_TYPE,
            "/api/test/unexpected")
        .andExpect(jsonPath("$.detail").value("An unexpected error occurred"))
        .andExpect(jsonPath("$.traceId", hasLength(12)))
        .andExpect(content().string(not(containsString("hunter2"))));
  }

  @Test
  void wrongJsonTypeNamesTheFieldWithoutParserDetails() throws Exception {
    var result =
        mockMvc.perform(
            post("/api/test/validate")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\": \"Ana\", \"count\": \"many\"}"));

    expectProblem(result, 400, "validation-error", "/api/test/validate")
        .andExpect(jsonPath("$.errors[0].field").value("count"))
        .andExpect(content().string(not(containsString("java"))));
  }
}
