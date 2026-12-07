package com.darvybm.mockupapi.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.request.EndpointRequest;
import com.darvybm.mockupapi.dto.request.ProjectRequest;
import com.darvybm.mockupapi.dto.request.ResponseRequest;
import com.darvybm.mockupapi.dto.request.RuleRequest;
import com.darvybm.mockupapi.dto.response.EndpointDetailResponse;
import com.darvybm.mockupapi.exception.ConflictException;
import com.darvybm.mockupapi.exception.ResourceNotFoundException;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.AuthMode;
import com.darvybm.mockupapi.model.enums.AuthType;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.UserRepository;
import com.darvybm.mockupapi.support.IntegrationTest;
import jakarta.persistence.EntityManager;
import jakarta.validation.ConstraintViolationException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@Transactional
class MockEndpointServiceIntegrationTest {

  @Autowired private MockEndpointService endpointService;
  @Autowired private ProjectService projectService;
  @Autowired private UserRepository userRepository;
  @Autowired private EntityManager entityManager;

  private User ana;
  private User luis;
  private UUID projectId;

  @BeforeEach
  void setUp() {
    ana = TestData.user(userRepository, "ana", UserRole.USER);
    luis = TestData.user(userRepository, "luis", UserRole.USER);
    projectId = projectService.create(new ProjectRequest("Bookstore", null), ana).id();
  }

  private EndpointDetailResponse createWithConditional() {
    return endpointService.create(
        projectId,
        TestData.endpoint(
            HttpMethod.GET,
            "/books/{id}",
            TestData.defaultResponse("{\"id\": 1}"),
            TestData.conditionalResponse(
                "Forbidden", 403, TestData.headerEquals("X-Role", "guest"))),
        ana);
  }

  @Test
  void createsEndpointWithResponsesAndRules() {
    EndpointDetailResponse endpoint = createWithConditional();

    assertThat(endpoint.id()).isNotNull();
    assertThat(endpoint.projectId()).isEqualTo(projectId);
    assertThat(endpoint.responses()).hasSize(2);
    assertThat(endpoint.responses())
        .filteredOn(r -> !r.defaultResponse())
        .singleElement()
        .satisfies(r -> {
          assertThat(r.statusCode()).isEqualTo(403);
          assertThat(r.headers()).containsEntry("X-Mock", "conditional");
          assertThat(r.rules())
              .singleElement()
              .satisfies(rule -> assertThat(rule.key()).isEqualTo("X-Role"));
          assertThat(r.failureStatusCode()).isEqualTo(503);
        });
  }

  @Test
  void rejectsEquivalentRouteWithDifferentParameterName() {
    createWithConditional();
    EndpointRequest equivalent = TestData.endpoint(HttpMethod.GET, "/books/{bookId}");

    assertThatThrownBy(() -> endpointService.create(projectId, equivalent, ana))
        .isInstanceOf(ConflictException.class)
        .hasMessageContaining("GET /books/{bookId}");
  }

  @Test
  void allowsSameRouteWithDifferentMethod() {
    createWithConditional();

    var put =
        endpointService.create(projectId, TestData.endpoint(HttpMethod.PUT, "/books/{id}"), ana);

    assertThat(put.method()).isEqualTo(HttpMethod.PUT);
  }

  @Test
  void rejectsUpdateThatCollidesWithAnotherEndpoint() {
    createWithConditional();
    UUID other =
        endpointService.create(projectId, TestData.endpoint(HttpMethod.GET, "/authors"), ana).id();

    assertThatThrownBy(() ->
            endpointService.update(
                projectId, other, TestData.endpoint(HttpMethod.GET, "/books/{x}"), ana))
        .isInstanceOf(ConflictException.class);
  }

  @Test
  void updateReplacesResponses() {
    UUID id = createWithConditional().id();

    var updated =
        endpointService.update(
            projectId,
            id,
            TestData.endpoint(HttpMethod.GET, "/books/{id}", TestData.defaultResponse("{}")),
            ana);
    entityManager.clear();

    assertThat(updated.responses()).hasSize(1);
    assertThat(endpointService.get(projectId, id, ana).responses()).hasSize(1);
  }

  @Test
  void rejectsEndpointWithTwoDefaultResponses() {
    EndpointRequest invalid =
        TestData.endpoint(
            HttpMethod.GET,
            "/books",
            TestData.defaultResponse("[]"),
            TestData.defaultResponse("[]"));

    assertThatThrownBy(() -> endpointService.create(projectId, invalid, ana))
        .isInstanceOfSatisfying(
            ConstraintViolationException.class,
            ex ->
                assertThat(ex.getConstraintViolations())
                    .anyMatch(v -> v.getPropertyPath().toString().equals("responses")));
  }

  @Test
  void rejectsInvalidJsonBodyWithFieldPath() {
    EndpointRequest invalid =
        TestData.endpoint(HttpMethod.GET, "/books", TestData.defaultResponse("{ not json"));

    assertThatThrownBy(() -> endpointService.create(projectId, invalid, ana))
        .isInstanceOfSatisfying(
            ConstraintViolationException.class,
            ex ->
                assertThat(ex.getConstraintViolations())
                    .anyMatch(v -> v.getPropertyPath().toString().equals("responses[0].body")));
  }

  @Test
  void keepsCustomAuthenticationWithoutExposingSecrets() {
    EndpointRequest request =
        customAuth(new AuthSettingsRequest(AuthType.BASIC, null, null, null, "root", "s3cret"));
    EndpointDetailResponse created = endpointService.create(projectId, request, ana);

    assertThat(created.authMode()).isEqualTo(AuthMode.CUSTOM);
    assertThat(created.auth()).isNotNull();
    assertThat(created.auth().basicUsername()).isEqualTo("root");
    assertThat(created.auth().basicPasswordConfigured()).isTrue();

    // Leaving the password out keeps the stored one.
    EndpointDetailResponse updated =
        endpointService.update(
            projectId,
            created.id(),
            customAuth(new AuthSettingsRequest(AuthType.BASIC, null, null, null, "admin", null)),
            ana);
    assertThat(updated.auth().basicUsername()).isEqualTo("admin");
    assertThat(updated.auth().basicPasswordConfigured()).isTrue();

    // Going back to the project authentication drops the endpoint credentials.
    EndpointDetailResponse inherited =
        endpointService.update(
            projectId, created.id(), TestData.endpoint(HttpMethod.GET, "/admin"), ana);
    assertThat(inherited.authMode()).isEqualTo(AuthMode.INHERIT);
    assertThat(inherited.auth()).isNull();
  }

  @Test
  void rejectsCustomAuthenticationWithoutScheme() {
    EndpointRequest invalid =
        customAuth(new AuthSettingsRequest(AuthType.NONE, null, null, null, null, null));

    assertThatThrownBy(() -> endpointService.create(projectId, invalid, ana))
        .isInstanceOfSatisfying(
            ConstraintViolationException.class,
            ex ->
                assertThat(ex.getConstraintViolations())
                    .anyMatch(v -> v.getPropertyPath().toString().equals("auth.type")));
  }

  @Test
  void rejectsCustomAuthenticationWithMissingCredentials() {
    EndpointRequest invalid =
        customAuth(new AuthSettingsRequest(AuthType.BEARER, null, null, "too-short", null, null));

    assertThatThrownBy(() -> endpointService.create(projectId, invalid, ana))
        .isInstanceOfSatisfying(
            ConstraintViolationException.class,
            ex ->
                assertThat(ex.getConstraintViolations())
                    .anyMatch(v -> v.getPropertyPath().toString().equals("auth.jwtSecret")));
  }

  private static EndpointRequest customAuth(AuthSettingsRequest auth) {
    return new EndpointRequest(
        "Admin",
        null,
        HttpMethod.GET,
        "/admin",
        true,
        null,
        AuthMode.CUSTOM,
        auth,
        List.of(TestData.defaultResponse("{}")));
  }

  @Test
  void duplicatesEndpointUnderFreePaths() {
    UUID id = createWithConditional().id();

    var first = endpointService.duplicate(projectId, id, ana);
    var second = endpointService.duplicate(projectId, id, ana);

    assertThat(first.pathTemplate()).isEqualTo("/books/{id}/copy");
    assertThat(second.pathTemplate()).isEqualTo("/books/{id}/copy-2");
    assertThat(first.name()).endsWith("(copy)");
    assertThat(first.responses()).hasSize(2);
  }

  @Test
  void togglesEnabled() {
    UUID id = createWithConditional().id();

    assertThat(endpointService.setEnabled(projectId, id, false, ana).enabled()).isFalse();
  }

  @Test
  void listsEndpointsWithResponseCount() {
    createWithConditional();
    endpointService.create(projectId, TestData.endpoint(HttpMethod.GET, "/authors"), ana);
    entityManager.clear();

    var page = endpointService.list(projectId, ana, PageRequest.of(0, 10));

    assertThat(page.totalElements()).isEqualTo(2);
    assertThat(page.content())
        .extracting(e -> e.pathTemplate() + ":" + e.responseCount())
        .containsExactlyInAnyOrder("/books/{id}:2", "/authors:1");
  }

  @Test
  void endpointsOfOtherUsersBehaveAsMissing() {
    UUID id = createWithConditional().id();
    EndpointRequest change = TestData.endpoint(HttpMethod.GET, "/hijacked");

    assertThatThrownBy(() -> endpointService.get(projectId, id, luis))
        .isInstanceOf(ResourceNotFoundException.class);
    assertThatThrownBy(() -> endpointService.update(projectId, id, change, luis))
        .isInstanceOf(ResourceNotFoundException.class);
    assertThatThrownBy(() -> endpointService.delete(projectId, id, luis))
        .isInstanceOf(ResourceNotFoundException.class);
    assertThatThrownBy(() -> endpointService.list(projectId, luis, PageRequest.of(0, 10)))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  void endpointCannotBeReachedThroughAnotherProject() {
    UUID id = createWithConditional().id();
    UUID otherProject = projectService.create(new ProjectRequest("Other", null), ana).id();

    assertThatThrownBy(() -> endpointService.get(otherProject, id, ana))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  void deletesEndpoint() {
    UUID id = createWithConditional().id();

    endpointService.delete(projectId, id, ana);
    entityManager.flush();

    assertThatThrownBy(() -> endpointService.get(projectId, id, ana))
        .isInstanceOf(ResourceNotFoundException.class);
    assertThat(endpointService.list(projectId, ana, PageRequest.of(0, 10)).content()).isEmpty();
  }

  @Test
  void keepsRulesValuesNullForExistenceOperators() {
    var rule = new RuleRequest(RuleSource.HEADER, "Authorization", RuleOperator.NOT_EXISTS, "");
    var request =
        TestData.endpoint(
            HttpMethod.GET,
            "/secure",
            TestData.defaultResponse("{}"),
            new ResponseRequest(
                "Unauthorized",
                false,
                1,
                null,
                401,
                "application/json",
                null,
                null,
                false,
                0,
                0,
                0,
                null,
                List.of(rule)));

    var created = endpointService.create(projectId, request, ana);

    assertThat(created.responses())
        .flatExtracting(r -> r.rules())
        .singleElement()
        .satisfies(r -> assertThat(r.value()).isNull());
  }
}
