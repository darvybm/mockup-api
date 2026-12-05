package com.darvybm.mockupapi.service;

import com.darvybm.mockupapi.dto.request.PasswordChangeRequest;
import com.darvybm.mockupapi.dto.request.PasswordResetRequest;
import com.darvybm.mockupapi.dto.request.UserCreateRequest;
import com.darvybm.mockupapi.dto.request.UserUpdateRequest;
import com.darvybm.mockupapi.dto.response.PageResponse;
import com.darvybm.mockupapi.dto.response.UserResponse;
import com.darvybm.mockupapi.exception.BusinessRuleException;
import com.darvybm.mockupapi.exception.ConflictException;
import com.darvybm.mockupapi.exception.ResourceNotFoundException;
import com.darvybm.mockupapi.mapper.UserMapper;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.ProjectRepository;
import com.darvybm.mockupapi.repository.UserRepository;
import com.darvybm.mockupapi.validation.EntityValidator;
import java.util.Locale;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * User administration (administrators only, enforced on each method) and self-service account
 * operations for any authenticated user.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {

  private static final String ADMIN_ONLY = "hasRole('ADMIN')";

  private final UserRepository userRepository;
  private final ProjectRepository projectRepository;
  private final PasswordEncoder passwordEncoder;
  private final UserMapper userMapper;
  private final EntityValidator entityValidator;

  @PreAuthorize(ADMIN_ONLY)
  public PageResponse<UserResponse> list(String query, Pageable pageable) {
    Page<User> page =
        query == null || query.isBlank()
            ? userRepository.findAll(pageable)
            : userRepository.search(query.strip(), pageable);
    return PageResponse.of(page, userMapper::toResponse);
  }

  @PreAuthorize(ADMIN_ONLY)
  public UserResponse get(UUID id) {
    return userMapper.toResponse(find(id));
  }

  @Transactional
  @PreAuthorize(ADMIN_ONLY)
  public UserResponse create(UserCreateRequest request) {
    String username = normalize(request.username());
    String email = normalize(request.email());
    if (userRepository.existsByUsername(username)) {
      throw new ConflictException("Username '" + username + "' is already taken");
    }
    if (userRepository.existsByEmail(email)) {
      throw new ConflictException("Email '" + email + "' is already registered");
    }

    User user =
        new User(
            request.name(),
            username,
            email,
            passwordEncoder.encode(request.password()),
            request.role());
    entityValidator.validate(user);
    return userMapper.toResponse(userRepository.saveAndFlush(user));
  }

  @Transactional
  @PreAuthorize(ADMIN_ONLY)
  public UserResponse update(UUID id, UserUpdateRequest request, User actingUser) {
    User user = find(id);
    String email = normalize(request.email());
    if (userRepository.existsByEmailAndIdNot(email, id)) {
      throw new ConflictException("Email '" + email + "' is already registered");
    }

    boolean self = user.getId().equals(actingUser.getId());
    boolean losesAdminAccess =
        user.isAdmin() && (request.role() != UserRole.ADMIN || !request.enabled());
    if (self && !request.enabled()) {
      throw new BusinessRuleException("You cannot disable your own account");
    }
    if (self && losesAdminAccess) {
      throw new BusinessRuleException("You cannot remove your own administrator access");
    }
    if (losesAdminAccess && user.isEnabled()) {
      requireAnotherActiveAdmin();
    }

    user.setName(request.name());
    user.setEmail(email);
    user.setRole(request.role());
    user.setEnabled(request.enabled());
    entityValidator.validate(user);
    return userMapper.toResponse(userRepository.saveAndFlush(user));
  }

  @Transactional
  @PreAuthorize(ADMIN_ONLY)
  public void resetPassword(UUID id, PasswordResetRequest request) {
    User user = find(id);
    user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
  }

  @Transactional
  public void changeOwnPassword(User currentUser, PasswordChangeRequest request) {
    User user = find(currentUser.getId());
    if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
      throw new BusinessRuleException("The current password is incorrect");
    }
    user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
  }

  /** Deletes a user together with all of their projects. */
  @Transactional
  @PreAuthorize(ADMIN_ONLY)
  public void delete(UUID id, User actingUser) {
    User user = find(id);
    if (user.getId().equals(actingUser.getId())) {
      throw new BusinessRuleException("You cannot delete your own account");
    }
    if (user.isAdmin() && user.isEnabled()) {
      requireAnotherActiveAdmin();
    }
    projectRepository.deleteAll(projectRepository.findAllByOwnerId(id));
    userRepository.delete(user);
  }

  private void requireAnotherActiveAdmin() {
    if (userRepository.countByRoleAndEnabledTrue(UserRole.ADMIN) <= 1) {
      throw new BusinessRuleException("At least one active administrator is required");
    }
  }

  private User find(UUID id) {
    return userRepository.findById(id).orElseThrow(() -> ResourceNotFoundException.of("User", id));
  }

  private static String normalize(String value) {
    return value.strip().toLowerCase(Locale.ROOT);
  }
}
