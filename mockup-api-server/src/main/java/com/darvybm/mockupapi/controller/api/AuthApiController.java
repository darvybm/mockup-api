package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.dto.request.LoginRequest;
import com.darvybm.mockupapi.dto.response.UserResponse;
import com.darvybm.mockupapi.exception.InvalidCredentialsException;
import com.darvybm.mockupapi.mapper.UserMapper;
import com.darvybm.mockupapi.repository.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.web.authentication.logout.CookieClearingLogoutHandler;
import org.springframework.security.web.authentication.logout.SecurityContextLogoutHandler;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfLogoutHandler;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Session-based sign-in for the single-page app. The session cookie is HttpOnly; unsafe requests
 * also need the CSRF token, including this one, so other sites cannot sign a user in or out.
 */
@Tag(name = "Authentication", description = "Sign in and out with a session cookie")
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthApiController {

  private static final String SESSION_COOKIE = "JSESSIONID";

  private final AuthenticationManager authenticationManager;
  private final SecurityContextRepository securityContextRepository;
  private final CsrfTokenRepository csrfTokenRepository;
  private final UserRepository userRepository;
  private final UserMapper userMapper;
  private final SecurityContextHolderStrategy contextHolder =
      SecurityContextHolder.getContextHolderStrategy();

  @Operation(summary = "Sign in", description = "Starts a session and returns the signed-in user.")
  @ProblemResponses({400, 403})
  @PostMapping("/login")
  public UserResponse login(
      @Valid @RequestBody LoginRequest request,
      HttpServletRequest httpRequest,
      HttpServletResponse httpResponse) {
    Authentication authentication;
    try {
      authentication =
          authenticationManager.authenticate(
              UsernamePasswordAuthenticationToken.unauthenticated(
                  request.username().strip().toLowerCase(Locale.ROOT), request.password()));
    } catch (AuthenticationException e) {
      throw new InvalidCredentialsException();
    }

    // Prevent session fixation: never keep a session id that existed before signing in.
    if (httpRequest.getSession(false) != null) {
      httpRequest.changeSessionId();
    }
    SecurityContext context = contextHolder.createEmptyContext();
    context.setAuthentication(authentication);
    contextHolder.setContext(context);
    securityContextRepository.saveContext(context, httpRequest, httpResponse);

    return userRepository
        .findByUsername(authentication.getName())
        .map(userMapper::toResponse)
        .orElseThrow(InvalidCredentialsException::new);
  }

  @Operation(summary = "Sign out", description = "Ends the session. Safe to call when signed out.")
  @ProblemResponses(403)
  @PostMapping("/logout")
  public ResponseEntity<Void> logout(HttpServletRequest request, HttpServletResponse response) {
    Authentication authentication = contextHolder.getContext().getAuthentication();
    new SecurityContextLogoutHandler().logout(request, response, authentication);
    new CsrfLogoutHandler(csrfTokenRepository).logout(request, response, authentication);
    new CookieClearingLogoutHandler(SESSION_COOKIE).logout(request, response, authentication);
    return ResponseEntity.noContent().build();
  }
}
