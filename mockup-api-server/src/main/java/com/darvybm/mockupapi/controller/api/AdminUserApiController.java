package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.dto.request.PasswordResetRequest;
import com.darvybm.mockupapi.dto.request.UserCreateRequest;
import com.darvybm.mockupapi.dto.request.UserUpdateRequest;
import com.darvybm.mockupapi.dto.response.PageResponse;
import com.darvybm.mockupapi.dto.response.UserResponse;
import com.darvybm.mockupapi.security.CurrentUserProvider;
import com.darvybm.mockupapi.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@Tag(name = "Users (admin)", description = "User administration; administrators only")
@RestController
@RequestMapping("/api/admin/users")
@RequiredArgsConstructor
public class AdminUserApiController {

  private static final Set<String> SORTABLE = Set.of("name", "username", "email", "createdAt");

  private final UserService userService;
  private final CurrentUserProvider currentUser;

  @Operation(
      summary = "List users",
      description =
          "Optional search on name, username and email. Sortable by name, username,"
              + " email, createdAt.")
  @ProblemResponses({400, 403})
  @GetMapping
  public PageResponse<UserResponse> list(
      @Parameter(description = "Text to search for") @RequestParam(required = false) String q,
      @ParameterObject @PageableDefault(sort = "username") Pageable pageable) {
    return userService.list(q, Pagination.restrictSort(pageable, SORTABLE));
  }

  @Operation(summary = "Create a user")
  @ProblemResponses({400, 403, 409})
  @PostMapping
  public ResponseEntity<UserResponse> create(@Valid @RequestBody UserCreateRequest request) {
    UserResponse user = userService.create(request);
    URI location =
        ServletUriComponentsBuilder.fromCurrentRequest()
            .path("/{id}")
            .buildAndExpand(user.id())
            .toUri();
    return ResponseEntity.created(location).body(user);
  }

  @Operation(summary = "Get a user")
  @ProblemResponses({400, 403, 404})
  @GetMapping("/{id}")
  public UserResponse get(@PathVariable UUID id) {
    return userService.get(id);
  }

  @Operation(
      summary = "Update a user",
      description = "The username cannot change. The last active administrator is protected.")
  @ProblemResponses({400, 403, 404, 409, 422})
  @PutMapping("/{id}")
  public UserResponse update(@PathVariable UUID id, @Valid @RequestBody UserUpdateRequest request) {
    return userService.update(id, request, currentUser.getCurrentUser());
  }

  @Operation(summary = "Set a new password for a user")
  @ProblemResponses({400, 403, 404})
  @PutMapping("/{id}/password")
  public ResponseEntity<Void> resetPassword(
      @PathVariable UUID id, @Valid @RequestBody PasswordResetRequest request) {
    userService.resetPassword(id, request);
    return ResponseEntity.noContent().build();
  }

  @Operation(summary = "Delete a user and all their projects")
  @ProblemResponses({400, 403, 404, 422})
  @DeleteMapping("/{id}")
  public ResponseEntity<Void> delete(@PathVariable UUID id) {
    userService.delete(id, currentUser.getCurrentUser());
    return ResponseEntity.noContent().build();
  }
}
