package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.dto.request.PasswordChangeRequest;
import com.darvybm.mockupapi.dto.response.UserResponse;
import com.darvybm.mockupapi.mapper.UserMapper;
import com.darvybm.mockupapi.security.CurrentUserProvider;
import com.darvybm.mockupapi.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Account", description = "The signed-in user")
@RestController
@RequestMapping("/api/me")
@RequiredArgsConstructor
public class AccountApiController {

  private final CurrentUserProvider currentUser;
  private final UserService userService;
  private final UserMapper userMapper;

  @Operation(summary = "Get your account")
  @GetMapping
  public UserResponse me() {
    return userMapper.toResponse(currentUser.getCurrentUser());
  }

  @Operation(summary = "Change your password", description = "Requires the current password.")
  @ProblemResponses({400, 403, 422})
  @PutMapping("/password")
  public ResponseEntity<Void> changePassword(@Valid @RequestBody PasswordChangeRequest request) {
    userService.changeOwnPassword(currentUser.getCurrentUser(), request);
    return ResponseEntity.noContent().build();
  }
}
