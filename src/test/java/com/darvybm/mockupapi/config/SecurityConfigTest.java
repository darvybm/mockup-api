package com.darvybm.mockupapi.config;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.redirectedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.darvybm.mockupapi.exception.ProblemDetails;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class SecurityConfigTest {

  @Autowired private MockMvc mockMvc;

  @Nested
  class Api {

    @Test
    void anonymousRequestGetsUnauthorizedProblem() throws Exception {
      mockMvc
          .perform(get("/api/projects"))
          .andExpect(status().isUnauthorized())
          .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
          .andExpect(jsonPath("$.type").value(ProblemDetails.TYPE_BASE_URI + "unauthorized"))
          .andExpect(jsonPath("$.instance").value("/api/projects"));
    }

    @Test
    @WithMockUser(roles = "USER")
    void adminRoutesRequireAdminRole() throws Exception {
      mockMvc
          .perform(get("/api/admin/users"))
          .andExpect(status().isForbidden())
          .andExpect(jsonPath("$.type").value(ProblemDetails.TYPE_BASE_URI + "access-denied"));
    }

    @Test
    @WithMockUser(roles = "USER")
    void unsafeRequestWithoutCsrfTokenIsRejected() throws Exception {
      mockMvc
          .perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON).content("{}"))
          .andExpect(status().isForbidden())
          .andExpect(jsonPath("$.type").value(ProblemDetails.TYPE_BASE_URI + "invalid-csrf-token"));
    }

    @Test
    @WithMockUser(roles = "USER")
    void unsafeRequestWithCsrfTokenPassesSecurity() throws Exception {
      // No controller exists yet, so passing security means reaching the 404 for the route.
      mockMvc
          .perform(
              post("/api/projects")
                  .with(csrf())
                  .contentType(MediaType.APPLICATION_JSON)
                  .content("{}"))
          .andExpect(status().isNotFound());
    }
  }

  @Nested
  class Web {

    @Test
    void anonymousPageRequestRedirectsToLogin() throws Exception {
      mockMvc
          .perform(get("/projects"))
          .andExpect(status().is3xxRedirection())
          .andExpect(redirectedUrl("/login"));
    }

    @Test
    void loginPageIsPublicAndSendsSecurityHeaders() throws Exception {
      mockMvc
          .perform(get("/login"))
          .andExpect(status().isOk())
          .andExpect(header().string("X-Frame-Options", "DENY"))
          .andExpect(header().string("Referrer-Policy", "strict-origin-when-cross-origin"))
          .andExpect(
              header().string("Content-Security-Policy", SecurityConfig.CONTENT_SECURITY_POLICY));
    }

    @Test
    @WithMockUser(roles = "USER")
    void adminPagesRequireAdminRole() throws Exception {
      mockMvc.perform(get("/admin/users")).andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(roles = "USER")
    void logoutRequiresPostWithCsrfToken() throws Exception {
      mockMvc.perform(post("/logout")).andExpect(status().isForbidden());
      mockMvc
          .perform(post("/logout").with(csrf()))
          .andExpect(status().is3xxRedirection())
          .andExpect(redirectedUrl("/login?logout"));
    }

    @Test
    void publicMockRoutesNeedNoSessionOrCsrfToken() throws Exception {
      // The mock engine is not implemented yet: reaching the 404 proves the route is public.
      mockMvc.perform(post("/m/k3x9q2/books")).andExpect(status().isNotFound());
    }
  }
}
