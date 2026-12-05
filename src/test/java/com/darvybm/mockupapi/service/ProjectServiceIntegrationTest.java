package com.darvybm.mockupapi.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.request.ProjectRequest;
import com.darvybm.mockupapi.dto.request.ProjectSettingsRequest;
import com.darvybm.mockupapi.dto.response.ProjectResponse;
import com.darvybm.mockupapi.exception.ConflictException;
import com.darvybm.mockupapi.exception.ResourceNotFoundException;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.AuthType;
import com.darvybm.mockupapi.model.enums.ErrorFormat;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import com.darvybm.mockupapi.model.enums.NamingConvention;
import com.darvybm.mockupapi.model.enums.PaginationStyle;
import com.darvybm.mockupapi.model.enums.ResponseEnvelope;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.validation.ConstraintViolationException;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional
class ProjectServiceIntegrationTest {

  @Autowired private ProjectService projectService;
  @Autowired private MockEndpointService endpointService;
  @Autowired private UserRepository userRepository;
  @Autowired private EntityManager entityManager;

  private User ana;
  private User luis;

  @BeforeEach
  void setUp() {
    ana = TestData.user(userRepository, "ana", UserRole.USER);
    luis = TestData.user(userRepository, "luis", UserRole.USER);
  }

  private ProjectResponse createBookstore(User owner) {
    return projectService.create(new ProjectRequest("Bookstore", "Sample store"), owner);
  }

  @Test
  void createsProjectWithPublicIdAndAuditing() {
    ProjectResponse project = createBookstore(ana);

    assertThat(project.id()).isNotNull();
    assertThat(project.publicId()).matches("^[a-z0-9]{8}$");
    assertThat(project.createdAt()).isNotNull();
    assertThat(project.settings().paginationStyle()).isEqualTo(PaginationStyle.PAGE);
    assertThat(project.auth().type()).isEqualTo(AuthType.NONE);
  }

  @Test
  void rejectsDuplicateNameForSameOwnerIgnoringCase() {
    createBookstore(ana);

    assertThatThrownBy(() -> projectService.create(new ProjectRequest("bookstore", null), ana))
        .isInstanceOf(ConflictException.class);
  }

  @Test
  void allowsSameNameForDifferentOwners() {
    createBookstore(ana);

    assertThat(createBookstore(luis).name()).isEqualTo("Bookstore");
  }

  @Test
  void projectsOfOtherUsersBehaveAsMissing() {
    UUID id = createBookstore(ana).id();
    ProjectRequest rename = new ProjectRequest("Stolen", null);

    assertThatThrownBy(() -> projectService.get(id, luis))
        .isInstanceOf(ResourceNotFoundException.class);
    assertThatThrownBy(() -> projectService.update(id, rename, luis))
        .isInstanceOf(ResourceNotFoundException.class);
    assertThatThrownBy(() -> projectService.delete(id, luis))
        .isInstanceOf(ResourceNotFoundException.class);
    assertThat(projectService.get(id, ana).name()).isEqualTo("Bookstore");
  }

  @Test
  void listsOnlyOwnProjectsWithEndpointCount() {
    UUID bookstore = createBookstore(ana).id();
    projectService.create(new ProjectRequest("Fitness Tracker", null), ana);
    projectService.create(new ProjectRequest("Food Delivery", null), luis);
    endpointService.create(bookstore, TestData.endpoint(HttpMethod.GET, "/books"), ana);
    endpointService.create(bookstore, TestData.endpoint(HttpMethod.POST, "/books"), ana);
    entityManager.clear();

    var page = projectService.list(ana, PageRequest.of(0, 10));

    assertThat(page.totalElements()).isEqualTo(2);
    assertThat(page.content())
        .filteredOn(p -> p.id().equals(bookstore))
        .singleElement()
        .satisfies(p -> assertThat(p.endpointCount()).isEqualTo(2));
  }

  @Test
  void updatesSettings() {
    UUID id = createBookstore(ana).id();
    var request =
        new ProjectSettingsRequest(
            PaginationStyle.CURSOR,
            ResponseEnvelope.DATA_META,
            NamingConvention.SNAKE_CASE,
            ErrorFormat.SIMPLE,
            true,
            List.of("https://app.example.com", " https://app.example.com "),
            250);

    var settings = projectService.updateSettings(id, request, ana).settings();

    assertThat(settings.paginationStyle()).isEqualTo(PaginationStyle.CURSOR);
    assertThat(settings.allowedOrigins()).containsExactly("https://app.example.com");
    assertThat(settings.defaultDelayMs()).isEqualTo(250);
  }

  @Test
  void rejectsInvalidAllowedOrigin() {
    UUID id = createBookstore(ana).id();
    var request =
        new ProjectSettingsRequest(
            PaginationStyle.PAGE,
            ResponseEnvelope.NONE,
            NamingConvention.CAMEL_CASE,
            ErrorFormat.PROBLEM_DETAILS,
            true,
            List.of("not an origin"),
            0);

    assertThatThrownBy(() -> projectService.updateSettings(id, request, ana))
        .isInstanceOf(ConstraintViolationException.class);
  }

  @Test
  void authSecretsAreWriteOnlyAndKeptWhenOmitted() {
    UUID id = createBookstore(ana).id();
    String secret = "s".repeat(32);
    projectService.updateAuth(
        id, new AuthSettingsRequest(AuthType.BEARER, null, null, secret, null, null), ana);

    var auth =
        projectService
            .updateAuth(
                id, new AuthSettingsRequest(AuthType.BEARER, null, null, null, null, null), ana)
            .auth();

    assertThat(auth.type()).isEqualTo(AuthType.BEARER);
    assertThat(auth.jwtSecretConfigured()).isTrue();
  }

  @Test
  void rejectsBearerAuthWithShortSecret() {
    UUID id = createBookstore(ana).id();
    var request = new AuthSettingsRequest(AuthType.BEARER, null, null, "short", null, null);

    assertThatThrownBy(() -> projectService.updateAuth(id, request, ana))
        .isInstanceOfSatisfying(
            ConstraintViolationException.class,
            ex ->
                assertThat(ex.getConstraintViolations())
                    .anyMatch(v -> v.getPropertyPath().toString().equals("auth.jwtSecret")));
  }

  @Test
  void regeneratesPublicId() {
    ProjectResponse project = createBookstore(ana);

    String regenerated = projectService.regeneratePublicId(project.id(), ana).publicId();

    assertThat(regenerated).isNotEqualTo(project.publicId()).matches("^[a-z0-9]{8}$");
  }

  @Test
  void deletesProjectWithItsEndpoints() {
    UUID id = createBookstore(ana).id();
    endpointService.create(id, TestData.endpoint(HttpMethod.GET, "/books"), ana);

    projectService.delete(id, ana);
    entityManager.flush();

    assertThatThrownBy(() -> projectService.get(id, ana))
        .isInstanceOf(ResourceNotFoundException.class);
  }
}
