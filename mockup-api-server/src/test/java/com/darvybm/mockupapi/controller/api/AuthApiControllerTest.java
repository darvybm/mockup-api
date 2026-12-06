package com.darvybm.mockupapi.controller.api;

import static org.hamcrest.Matchers.endsWith;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;

class AuthApiControllerTest extends ApiTestSupport {

  @Autowired private PasswordEncoder passwordEncoder;

  @BeforeEach
  void setUp() {
    userRepository.saveAndFlush(
        new User(
            "Ana", "ana", "ana@example.com", passwordEncoder.encode("Secret123"), UserRole.USER));
    User disabled =
        new User(
            "Old", "old", "old@example.com", passwordEncoder.encode("Secret123"), UserRole.USER);
    disabled.setEnabled(false);
    userRepository.saveAndFlush(disabled);
  }

  private static String credentials(String username, String password) {
    return "{\"username\": \"" + username + "\", \"password\": \"" + password + "\"}";
  }

  private MockHttpSession login(String username, String password) throws Exception {
    return (MockHttpSession)
        mockMvc
            .perform(json(post("/api/auth/login"), credentials(username, password)).with(csrf()))
            .andExpect(status().isOk())
            .andReturn()
            .getRequest()
            .getSession(false);
  }

  @Test
  void signsInAndKeepsTheUserInTheSession() throws Exception {
    MockHttpSession session = login("ANA", "Secret123");

    mockMvc
        .perform(get("/api/me").session(session))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.username").value("ana"));
  }

  @Test
  void returnsTheUserWithoutPasswordHash() throws Exception {
    mockMvc
        .perform(json(post("/api/auth/login"), credentials("ana", "Secret123")).with(csrf()))
        .andExpect(jsonPath("$.role").value("USER"))
        .andExpect(jsonPath("$.passwordHash").doesNotExist());
  }

  @Test
  void wrongPasswordUnknownUserAndDisabledAccountGetTheSameAnswer() throws Exception {
    for (String body :
        new String[] {
          credentials("ana", "Wrong1234"),
          credentials("nobody", "Secret123"),
          credentials("old", "Secret123")
        }) {
      mockMvc
          .perform(json(post("/api/auth/login"), body).with(csrf()))
          .andExpect(status().isUnauthorized())
          .andExpect(jsonPath("$.type", endsWith("/invalid-credentials")))
          .andExpect(jsonPath("$.detail").value("Invalid username or password"));
    }
  }

  @Test
  void signInRequiresTheCsrfToken() throws Exception {
    mockMvc
        .perform(json(post("/api/auth/login"), credentials("ana", "Secret123")))
        .andExpect(status().isForbidden());
  }

  @Test
  void rejectsBlankCredentials() throws Exception {
    mockMvc
        .perform(json(post("/api/auth/login"), credentials("", "")).with(csrf()))
        .andExpect(status().isBadRequest());
  }

  @Test
  void signOutEndsTheSession() throws Exception {
    MockHttpSession session = login("ana", "Secret123");

    mockMvc
        .perform(post("/api/auth/logout").session(session).with(csrf()))
        .andExpect(status().isNoContent());
    mockMvc.perform(get("/api/me").session(session)).andExpect(status().isUnauthorized());
  }

  @Test
  void signOutWhenSignedOutIsHarmless() throws Exception {
    mockMvc.perform(post("/api/auth/logout").with(csrf())).andExpect(status().isNoContent());
  }
}
