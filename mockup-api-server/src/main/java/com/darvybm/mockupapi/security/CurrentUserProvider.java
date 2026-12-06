package com.darvybm.mockupapi.security;

import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** Resolves the {@link User} entity of the currently authenticated principal. */
@Component
@RequiredArgsConstructor
public class CurrentUserProvider {

  private final UserRepository userRepository;

  public User getCurrentUser() {
    Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
    if (authentication == null
        || !authentication.isAuthenticated()
        || authentication instanceof AnonymousAuthenticationToken) {
      throw new AuthenticationCredentialsNotFoundException("No authenticated user");
    }
    return userRepository
        .findByUsername(authentication.getName())
        .orElseThrow(
            () -> new AuthenticationCredentialsNotFoundException("Authenticated user not found"));
  }
}
