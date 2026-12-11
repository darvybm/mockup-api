package com.darvybm.mockupapi.controller.api;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasItems;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;

class OpenApiDocumentationTest extends ApiTestSupport {

  /** Where the web app's contract check reads the server's document from. */
  private static final Path EXPORTED_DOCUMENT = Path.of("build", "openapi.json");

  /**
   * Saves the OpenAPI document the server publishes, so the web app can check that its contract
   * (src/lib/api/schema.d.ts) matches what is implemented. Runs with the rest of the build.
   */
  @Test
  void exportsTheDocumentForTheContractCheck() throws Exception {
    String document =
        mockMvc
            .perform(get("/v3/api-docs"))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();
    Files.createDirectories(EXPORTED_DOCUMENT.getParent());
    Files.writeString(EXPORTED_DOCUMENT, document);
  }

  @Test
  void specIsPublicAndDescribesOnlyTheManagementApi() throws Exception {
    mockMvc
        .perform(get("/v3/api-docs"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.info.title").value("MockupAPI management API"))
        .andExpect(jsonPath("$.paths", hasKey("/api/projects")))
        .andExpect(jsonPath("$.paths", hasKey("/api/projects/{projectId}/endpoints/{id}")))
        .andExpect(jsonPath("$.paths", not(hasKey("/error/api"))))
        .andExpect(jsonPath("$.components.schemas.ProblemDetail").exists())
        .andExpect(jsonPath("$.paths['/api/projects'].post.responses['409']").exists());
  }

  @Test
  void responseFieldsAreRequiredAndOnlyNullableOnesAcceptNull() throws Exception {
    String schemas = "$.components.schemas.";
    mockMvc
        .perform(get("/v3/api-docs"))
        .andExpect(status().isOk())
        .andExpect(jsonPath(schemas + "UserResponse.required", hasItems("id", "name", "role")))
        .andExpect(jsonPath(schemas + "ProjectResponse.required", hasItems("description")))
        .andExpect(
            jsonPath(schemas + "ProjectResponse.properties.description.type", hasItem("null")))
        .andExpect(jsonPath(schemas + "ProjectResponse.properties.name.type", not(hasItem("null"))))
        .andExpect(
            jsonPath(schemas + "PageResponseProjectSummaryResponse.required", hasItems("content")))
        // Request bodies keep the required fields derived from their validation annotations.
        .andExpect(jsonPath(schemas + "ProjectRequest.required", not(hasItem("description"))));
  }

  @Test
  void swaggerUiIsPublicWithItsOwnContentSecurityPolicy() throws Exception {
    mockMvc
        .perform(get("/swagger-ui/index.html"))
        .andExpect(status().isOk())
        .andExpect(
            header()
                .string(
                    "Content-Security-Policy",
                    org.hamcrest.Matchers.containsString("style-src 'self' 'unsafe-inline'")));
  }
}
