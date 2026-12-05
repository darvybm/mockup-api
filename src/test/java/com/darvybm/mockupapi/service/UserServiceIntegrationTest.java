package com.darvybm.mockupapi.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.darvybm.mockupapi.dto.request.PasswordChangeRequest;
import com.darvybm.mockupapi.dto.request.PasswordResetRequest;
import com.darvybm.mockupapi.dto.request.ProjectRequest;
import com.darvybm.mockupapi.dto.request.UserCreateRequest;
import com.darvybm.mockupapi.dto.request.UserUpdateRequest;
import com.darvybm.mockupapi.exception.BusinessRuleException;
import com.darvybm.mockupapi.exception.ConflictException;
import com.darvybm.mockupapi.exception.ResourceNotFoundException;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.ProjectRepository;
import com.darvybm.mockupapi.repository.UserRepository;
import jakarta.persistence.EntityManager;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest
@Transactional
@WithMockUser(roles = "ADMIN")
class UserServiceIntegrationTest {

  @Autowired private UserService userService;
  @Autowired private ProjectService projectService;
  @Autowired private UserRepository userRepository;
  @Autowired private ProjectRepository projectRepository;
  @Autowired private PasswordEncoder passwordEncoder;
  @Autowired private EntityManager entityManager;

  private User admin;

  @BeforeEach
  void setUp() {
    admin = TestData.user(userRepository, "admin", UserRole.ADMIN);
  }

  private UUID createUser(String username, UserRole role) {
    return userService
        .create(
            new UserCreateRequest(
                "Test " + username, username, username + "@example.com", "Secret123", role))
        .id();
  }

  private UserUpdateRequest update(String email, UserRole role, boolean enabled) {
    return new UserUpdateRequest("Updated", email, role, enabled);
  }

  @Test
  void createsUserWithNormalizedFieldsAndHashedPassword() {
    var created =
        userService.create(
            new UserCreateRequest(
                "Ana Rodríguez", "Ana.R", "Ana@Example.com", "Secret123", UserRole.USER));

    assertThat(created.username()).isEqualTo("ana.r");
    assertThat(created.email()).isEqualTo("ana@example.com");
    User stored = userRepository.findById(created.id()).orElseThrow();
    assertThat(stored.getPasswordHash()).isNotEqualTo("Secret123");
    assertThat(passwordEncoder.matches("Secret123", stored.getPasswordHash())).isTrue();
  }

  @Test
  void rejectsDuplicateUsernameAndEmail() {
    createUser("ana", UserRole.USER);

    assertThatThrownBy(() ->
            userService.create(
                new UserCreateRequest("X", "ANA", "other@example.com", "Secret123", UserRole.USER)))
        .isInstanceOf(ConflictException.class)
        .hasMessageContaining("Username");
    assertThatThrownBy(() ->
            userService.create(
                new UserCreateRequest("X", "other", "ana@example.com", "Secret123", UserRole.USER)))
        .isInstanceOf(ConflictException.class)
        .hasMessageContaining("Email");
  }

  @Test
  void searchesByNameUsernameOrEmail() {
    createUser("ana", UserRole.USER);
    createUser("luis", UserRole.USER);

    assertThat(userService.list("LUIS", PageRequest.of(0, 10)).content())
        .singleElement()
        .satisfies(u -> assertThat(u.username()).isEqualTo("luis"));
    assertThat(userService.list(null, PageRequest.of(0, 10)).totalElements()).isEqualTo(3);
  }

  @Test
  void updatesUserAndRejectsTakenEmail() {
    UUID ana = createUser("ana", UserRole.USER);
    createUser("luis", UserRole.USER);

    assertThat(
            userService
                .update(ana, update("ana.new@example.com", UserRole.ADMIN, true), admin)
                .role())
        .isEqualTo(UserRole.ADMIN);
    assertThatThrownBy(
            () -> userService.update(ana, update("luis@example.com", UserRole.USER, true), admin))
        .isInstanceOf(ConflictException.class);
  }

  @Test
  void adminCannotRemoveOwnAccessOrDisableSelf() {
    assertThatThrownBy(() ->
            userService.update(
                admin.getId(), update("admin@example.com", UserRole.USER, true), admin))
        .isInstanceOf(BusinessRuleException.class);
    assertThatThrownBy(() ->
            userService.update(
                admin.getId(), update("admin@example.com", UserRole.ADMIN, false), admin))
        .isInstanceOf(BusinessRuleException.class);
  }

  @Test
  void lastActiveAdminCannotBeDemotedOrDeleted() {
    UUID other = createUser("root", UserRole.USER);
    User otherUser = userRepository.findById(other).orElseThrow();

    assertThatThrownBy(() ->
            userService.update(
                admin.getId(), update("admin@example.com", UserRole.USER, true), otherUser))
        .isInstanceOf(BusinessRuleException.class)
        .hasMessageContaining("active administrator");
    assertThatThrownBy(() -> userService.delete(admin.getId(), otherUser))
        .isInstanceOf(BusinessRuleException.class);
  }

  @Test
  void adminCanBeDemotedWhenAnotherActiveAdminExists() {
    UUID second = createUser("second", UserRole.ADMIN);

    var demoted =
        userService.update(second, update("second@example.com", UserRole.USER, true), admin);

    assertThat(demoted.role()).isEqualTo(UserRole.USER);
  }

  @Test
  void userCannotDeleteOwnAccount() {
    assertThatThrownBy(() -> userService.delete(admin.getId(), admin))
        .isInstanceOf(BusinessRuleException.class);
  }

  @Test
  void deletingUserAlsoDeletesTheirProjects() {
    UUID ana = createUser("ana", UserRole.USER);
    User anaUser = userRepository.findById(ana).orElseThrow();
    projectService.create(new ProjectRequest("Bookstore", null), anaUser);

    userService.delete(ana, admin);
    entityManager.flush();

    assertThat(userRepository.findById(ana)).isEmpty();
    assertThat(projectRepository.findAllByOwnerId(ana)).isEmpty();
  }

  @Test
  void changesOwnPasswordOnlyWithCorrectCurrentPassword() {
    UUID ana = createUser("ana", UserRole.USER);
    User anaUser = userRepository.findById(ana).orElseThrow();

    assertThatThrownBy(() ->
            userService.changeOwnPassword(
                anaUser, new PasswordChangeRequest("Wrong123", "NewPass456")))
        .isInstanceOf(BusinessRuleException.class);

    userService.changeOwnPassword(anaUser, new PasswordChangeRequest("Secret123", "NewPass456"));
    entityManager.flush();

    assertThat(
            passwordEncoder.matches(
                "NewPass456", userRepository.findById(ana).orElseThrow().getPasswordHash()))
        .isTrue();
  }

  @Test
  void adminResetsPassword() {
    UUID ana = createUser("ana", UserRole.USER);

    userService.resetPassword(ana, new PasswordResetRequest("Reset789x"));
    entityManager.flush();

    assertThat(
            passwordEncoder.matches(
                "Reset789x", userRepository.findById(ana).orElseThrow().getPasswordHash()))
        .isTrue();
  }

  @Test
  void missingUserIsNotFound() {
    assertThatThrownBy(() -> userService.get(UUID.randomUUID()))
        .isInstanceOf(ResourceNotFoundException.class);
  }

  @Test
  @WithMockUser(roles = "USER")
  void administrationRequiresAdminRole() {
    UserCreateRequest request =
        new UserCreateRequest("X", "intruder", "intruder@example.com", "Secret123", UserRole.USER);

    assertThatThrownBy(() -> userService.list(null, PageRequest.of(0, 10)))
        .isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> userService.create(request)).isInstanceOf(AccessDeniedException.class);
    assertThatThrownBy(() -> userService.delete(admin.getId(), admin))
        .isInstanceOf(AccessDeniedException.class);
  }

  @Test
  @WithMockUser(roles = "USER")
  void anyUserCanChangeOwnPassword() {
    UUID ana = createUserAsAdmin("ana");
    User anaUser = userRepository.findById(ana).orElseThrow();

    userService.changeOwnPassword(anaUser, new PasswordChangeRequest("Secret123", "NewPass456"));
  }

  private UUID createUserAsAdmin(String username) {
    return userRepository
        .saveAndFlush(
            new User(
                "Test " + username,
                username,
                username + "@example.com",
                passwordEncoder.encode("Secret123"),
                UserRole.USER))
        .getId();
  }
}
