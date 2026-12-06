package com.darvybm.mockupapi.bootstrap;

import com.darvybm.mockupapi.config.AdminProperties;
import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.request.EndpointRequest;
import com.darvybm.mockupapi.dto.request.ProjectRequest;
import com.darvybm.mockupapi.dto.request.ResponseRequest;
import com.darvybm.mockupapi.dto.request.RuleRequest;
import com.darvybm.mockupapi.dto.response.ProjectResponse;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.AuthMode;
import com.darvybm.mockupapi.model.enums.AuthType;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import com.darvybm.mockupapi.repository.ProjectRepository;
import com.darvybm.mockupapi.repository.UserRepository;
import com.darvybm.mockupapi.service.MockEndpointService;
import com.darvybm.mockupapi.service.ProjectService;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Creates fictional sample projects for the initial administrator, showing each engine feature:
 * path parameters, conditional responses, latency, simulated failures and API key authentication.
 * Idempotent: projects that already exist are left untouched.
 */
@Slf4j
@Component
@Order(2)
@RequiredArgsConstructor
@ConditionalOnProperty(name = "mockupapi.sample-data.enabled", havingValue = "true")
public class SampleDataLoader implements ApplicationRunner {

  static final String BOOKSTORE = "Bookstore";
  static final String FITNESS = "Fitness Tracker";
  static final String FITNESS_API_KEY = "fitness-demo-key";

  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final ProjectService projectService;
  private final MockEndpointService endpointService;
  private final AdminProperties adminProperties;

  @Override
  public void run(ApplicationArguments args) {
    User owner = userRepository.findByUsername(adminProperties.username()).orElse(null);
    if (owner == null) {
      log.info("Sample data skipped: administrator '{}' not found.", adminProperties.username());
      return;
    }
    if (!projectRepository.existsByOwnerIdAndNameIgnoreCase(owner.getId(), BOOKSTORE)) {
      announce(createBookstore(owner));
    }
    if (!projectRepository.existsByOwnerIdAndNameIgnoreCase(owner.getId(), FITNESS)) {
      announce(createFitnessTracker(owner));
    }
  }

  private ProjectResponse createBookstore(User owner) {
    ProjectResponse project =
        projectService.create(
            new ProjectRequest(BOOKSTORE, "Online bookstore catalogue and checkout."), owner);

    endpoint(
        project,
        owner,
        HttpMethod.GET,
        "/books",
        "List books",
        ok(
            200,
            """
            [
              {"id": 1, "title": "El nombre del viento", "author": "Patrick Rothfuss", "price": 18.50},
              {"id": 2, "title": "Cien años de soledad", "author": "Gabriel García Márquez", "price": 15.90},
              {"id": 3, "title": "Dune", "author": "Frank Herbert", "price": 21.00}
            ]\
            """));
    endpoint(
        project,
        owner,
        HttpMethod.GET,
        "/books/featured",
        "Featured book",
        ok(
            200,
            """
            {"id": 3, "title": "Dune", "author": "Frank Herbert", "price": 21.00, "featured": true}\
            """));
    endpoint(
        project,
        owner,
        HttpMethod.GET,
        "/books/{id}",
        "Get a book",
        ok(
            200,
            """
            {"id": 1, "title": "El nombre del viento", "author": "Patrick Rothfuss", "price": 18.50}\
            """),
        when(
            "Not found",
            404,
            """
            {"error": "Book not found"}\
            """,
            new RuleRequest(RuleSource.PATH_PARAM, "id", RuleOperator.EQUALS, "404")));
    endpoint(
        project,
        owner,
        HttpMethod.POST,
        "/books",
        "Create a book",
        ok(
            201,
            """
            {"id": 4, "title": "New book", "author": "Unknown", "price": 0}\
            """));
    endpoint(
        project,
        owner,
        HttpMethod.POST,
        "/auth/login",
        "Sign in",
        ok(
            200,
            """
            {"token": "sample-token", "expiresIn": 3600}\
            """),
        when(
            "Account locked",
            423,
            """
            {"error": "Account locked"}\
            """,
            new RuleRequest(RuleSource.BODY, "$.username", RuleOperator.EQUALS, "blocked")),
        when(
            "Wrong password",
            401,
            """
            {"error": "Invalid credentials"}\
            """,
            new RuleRequest(RuleSource.BODY, "$.password", RuleOperator.EQUALS, "wrong")));
    endpoint(
        project,
        owner,
        HttpMethod.GET,
        "/stats/sales",
        "Sales statistics (slow)",
        response(
            "OK",
            true,
            0,
            200,
            """
            {"today": 42, "week": 315, "month": 1280}\
            """,
            600,
            1200,
            0,
            null));
    endpoint(
        project,
        owner,
        HttpMethod.GET,
        "/inventory",
        "Inventory (fails 25% of calls)",
        response(
            "OK",
            true,
            0,
            200,
            """
            {"inStock": 128, "reserved": 12}\
            """,
            0,
            0,
            25,
            null));
    return project;
  }

  private ProjectResponse createFitnessTracker(User owner) {
    ProjectResponse project =
        projectService.create(
            new ProjectRequest(FITNESS, "Workout log protected with an API key."), owner);
    projectService.updateAuth(
        project.id(),
        new AuthSettingsRequest(AuthType.API_KEY, "X-Api-Key", FITNESS_API_KEY, null, null, null),
        owner);

    endpoint(
        project,
        owner,
        HttpMethod.GET,
        "/workouts",
        "List workouts",
        ok(
            200,
            """
            [
              {"id": 1, "type": "Running", "minutes": 35, "date": "2026-11-28"},
              {"id": 2, "type": "Cycling", "minutes": 60, "date": "2026-11-30"}
            ]\
            """));
    endpoint(
        project,
        owner,
        HttpMethod.GET,
        "/workouts/{id}",
        "Get a workout",
        ok(
            200,
            """
            {"id": 1, "type": "Running", "minutes": 35, "date": "2026-11-28"}\
            """));
    endpointService.create(
        project.id(),
        new EndpointRequest(
            "Health check",
            "Public endpoint: no API key required.",
            HttpMethod.GET,
            "/health",
            true,
            null,
            AuthMode.NONE,
            List.of(ok(200, "{\"status\": \"UP\"}"))),
        owner);
    return project;
  }

  private void endpoint(
      ProjectResponse project,
      User owner,
      HttpMethod method,
      String path,
      String name,
      ResponseRequest... responses) {
    endpointService.create(
        project.id(),
        new EndpointRequest(name, null, method, path, true, null, null, List.of(responses)),
        owner);
  }

  private static ResponseRequest ok(int status, String body) {
    return response("Default", true, 0, status, body, 0, 0, 0, null);
  }

  private static ResponseRequest when(String name, int status, String body, RuleRequest rule) {
    return response(name, false, 1, status, body, 0, 0, 0, List.of(rule));
  }

  private static ResponseRequest response(
      String name,
      boolean isDefault,
      int priority,
      int status,
      String body,
      int delayMin,
      int delayMax,
      int failureRate,
      List<RuleRequest> rules) {
    return new ResponseRequest(
        name,
        isDefault,
        priority,
        null,
        status,
        "application/json",
        Map.of(),
        body,
        false,
        delayMin,
        delayMax,
        failureRate,
        null,
        rules);
  }

  private static void announce(ProjectResponse project) {
    log.info("Sample project '{}' available at /m/{}", project.name(), project.publicId());
  }
}
