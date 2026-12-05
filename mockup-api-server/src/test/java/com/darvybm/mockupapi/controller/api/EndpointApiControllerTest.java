package com.darvybm.mockupapi.controller.api;

import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

class EndpointApiControllerTest extends ApiTestSupport {

  private static final String ENDPOINT =
      """
      {"name": "Get book", "method": "GET", "pathTemplate": "%s", "enabled": true,
       "responses": [{"name": "OK", "defaultResponse": true, "statusCode": 200,
                      "contentType": "application/json", "body": "{\\"id\\": 1}"}]}
      """;

  @Autowired private EntityManager entityManager;

  private User ana;
  private String base;

  @BeforeEach
  void setUp() throws Exception {
    ana = createUser("ana", UserRole.USER);
    String projectId =
        body(mockMvc.perform(
                json(post("/api/projects"), "{\"name\": \"Bookstore\"}").with(as(ana))))
            .get("id")
            .asString();
    base = "/api/projects/" + projectId + "/endpoints";
  }

  private String create(String path) throws Exception {
    return body(mockMvc.perform(json(post(base), ENDPOINT.formatted(path)).with(as(ana))))
        .get("id")
        .asString();
  }

  @Test
  void createsEndpointWithLocation() throws Exception {
    mockMvc
        .perform(json(post(base), ENDPOINT.formatted("/books/{id}")).with(as(ana)))
        .andExpect(status().isCreated())
        .andExpect(header().string("Location", matchesPattern(".*" + base + "/[0-9a-f-]{36}")))
        .andExpect(jsonPath("$.responses[0].statusCode").value(200));
  }

  @Test
  void rejectsEquivalentRouteWithConflict() throws Exception {
    create("/books/{id}");

    mockMvc
        .perform(json(post(base), ENDPOINT.formatted("/books/{bookId}")).with(as(ana)))
        .andExpect(status().isConflict());
  }

  @Test
  void reportsEntityRuleViolationsWithFieldPaths() throws Exception {
    String twoDefaults =
        """
        {"name": "Bad", "method": "GET", "pathTemplate": "/bad", "enabled": true,
         "responses": [
           {"name": "A", "defaultResponse": true, "statusCode": 200, "contentType": "text/plain"},
           {"name": "B", "defaultResponse": true, "statusCode": 200, "contentType": "text/plain"}]}
        """;

    mockMvc
        .perform(json(post(base), twoDefaults).with(as(ana)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors[0].field").value("responses"));
  }

  @Test
  void listsGetsTogglesDuplicatesAndDeletes() throws Exception {
    String id = create("/books/{id}");
    // Requests share the test transaction; reload so the computed counter is read from the
    // database.
    entityManager.clear();

    mockMvc
        .perform(get(base).with(as(ana)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content[0].responseCount").value(1));
    mockMvc
        .perform(json(patch(base + "/" + id), "{\"enabled\": false}").with(as(ana)))
        .andExpect(jsonPath("$.enabled").value(false));
    mockMvc
        .perform(post(base + "/" + id + "/duplicate").with(as(ana)))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.pathTemplate").value("/books/{id}/copy"));
    mockMvc.perform(delete(base + "/" + id).with(as(ana))).andExpect(status().isNoContent());
    mockMvc.perform(get(base + "/" + id).with(as(ana))).andExpect(status().isNotFound());
  }

  @Test
  void replacesEndpoint() throws Exception {
    String id = create("/books/{id}");

    mockMvc
        .perform(json(put(base + "/" + id), ENDPOINT.formatted("/books/{isbn}")).with(as(ana)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.pathTemplate").value("/books/{isbn}"));
  }

  @Test
  void patchRequiresEnabledFlag() throws Exception {
    String id = create("/books/{id}");

    mockMvc
        .perform(json(patch(base + "/" + id), "{}").with(as(ana)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors[0].field").value("enabled"));
  }

  @Test
  void otherUsersCannotReachEndpoints() throws Exception {
    create("/books/{id}");
    User luis = createUser("luis", UserRole.USER);

    mockMvc.perform(get(base).with(as(luis))).andExpect(status().isNotFound());
  }
}
