package com.darvybm.mockupapi.controller.api;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Shared setup for API tests: real services and database, a signed-in user and CSRF token. */
@SpringBootTest
@AutoConfigureMockMvc
@Transactional
abstract class ApiTestSupport {

  @Autowired protected MockMvc mockMvc;
  @Autowired protected UserRepository userRepository;
  @Autowired protected JsonMapper jsonMapper;

  protected User createUser(String username, UserRole role) {
    return userRepository.saveAndFlush(
        new User("Test " + username, username, username + "@example.com", "{noop}Secret123", role));
  }

  /** Authenticates the request as the given user and adds a valid CSRF token. */
  protected static RequestPostProcessor as(User user) {
    RequestPostProcessor principal = user(user.getUsername()).roles(user.getRole().name());
    return (MockHttpServletRequest request) ->
        csrf().postProcessRequest(principal.postProcessRequest(request));
  }

  protected static MockHttpServletRequestBuilder json(
      MockHttpServletRequestBuilder builder, String body) {
    return builder.contentType(MediaType.APPLICATION_JSON).content(body);
  }

  protected JsonNode body(org.springframework.test.web.servlet.ResultActions result)
      throws Exception {
    return jsonMapper.readTree(result.andReturn().getResponse().getContentAsString());
  }
}
