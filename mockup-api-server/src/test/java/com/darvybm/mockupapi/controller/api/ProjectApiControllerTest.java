package com.darvybm.mockupapi.controller.api;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ProjectApiControllerTest extends ApiTestSupport {

  private User ana;
  private User luis;

  @BeforeEach
  void setUp() {
    ana = createUser("ana", UserRole.USER);
    luis = createUser("luis", UserRole.USER);
  }

  private String create(User owner, String name) throws Exception {
    return body(mockMvc.perform(
            json(post("/api/projects"), "{\"name\": \"" + name + "\"}").with(as(owner))))
        .get("id")
        .asString();
  }

  @Test
  void createsProjectWithLocationHeader() throws Exception {
    mockMvc
        .perform(
            json(post("/api/projects"), "{\"name\": \"Bookstore\", \"description\": \"Sample\"}")
                .with(as(ana)))
        .andExpect(status().isCreated())
        .andExpect(
            header()
                .string(
                    "Location",
                    org.hamcrest.Matchers.matchesPattern(".*/api/projects/[0-9a-f-]{36}")))
        .andExpect(jsonPath("$.name").value("Bookstore"))
        .andExpect(jsonPath("$.publicId").isString())
        .andExpect(jsonPath("$.auth.type").value("NONE"));
  }

  @Test
  void rejectsInvalidProjectWithFieldErrors() throws Exception {
    mockMvc
        .perform(json(post("/api/projects"), "{\"name\": \"\"}").with(as(ana)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors[0].field").value("name"));
  }

  @Test
  void savesAndChangesTheFolderColorAndIcon() throws Exception {
    String id =
        body(mockMvc
                .perform(
                    json(
                            post("/api/projects"),
                            "{\"name\": \"Pokedex\", \"color\": \"RED\", \"icon\": \"games\"}")
                        .with(as(ana)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.color").value("RED"))
                .andExpect(jsonPath("$.icon").value("games")))
            .get("id")
            .asString();

    mockMvc
        .perform(
            json(
                    put("/api/projects/" + id),
                    "{\"name\": \"Pokedex\", \"color\": \"TEAL\", \"icon\": \"heart-pulse\"}")
                .with(as(ana)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.color").value("TEAL"))
        .andExpect(jsonPath("$.icon").value("heart-pulse"));
    mockMvc
        .perform(get("/api/projects").with(as(ana)))
        .andExpect(jsonPath("$.content[0].color").value("TEAL"))
        .andExpect(jsonPath("$.content[0].icon").value("heart-pulse"));
  }

  @Test
  void colorAndIconAreOptional() throws Exception {
    mockMvc
        .perform(json(post("/api/projects"), "{\"name\": \"Plain\"}").with(as(ana)))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.color").value(org.hamcrest.Matchers.nullValue()))
        .andExpect(jsonPath("$.icon").value(org.hamcrest.Matchers.nullValue()));
  }

  @Test
  void rejectsIconsThatAreNotKeys() throws Exception {
    mockMvc
        .perform(
            json(post("/api/projects"), "{\"name\": \"Shop\", \"icon\": \"<svg>\"}").with(as(ana)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors[0].field").value("icon"));
  }

  @Test
  void rejectsColorsOutsideThePalette() throws Exception {
    mockMvc
        .perform(
            json(post("/api/projects"), "{\"name\": \"Shop\", \"color\": \"MAGENTA\"}")
                .with(as(ana)))
        .andExpect(status().isBadRequest());
  }

  @Test
  void rejectsDuplicateNameWithConflict() throws Exception {
    create(ana, "Bookstore");

    mockMvc
        .perform(json(post("/api/projects"), "{\"name\": \"bookstore\"}").with(as(ana)))
        .andExpect(status().isConflict());
  }

  @Test
  void listsOwnProjectsPaginated() throws Exception {
    create(ana, "Alpha");
    create(ana, "Beta");
    create(luis, "Gamma");

    mockMvc
        .perform(get("/api/projects").param("size", "1").param("sort", "name,asc").with(as(ana)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.content", hasSize(1)))
        .andExpect(jsonPath("$.content[0].name").value("Alpha"))
        .andExpect(jsonPath("$.totalElements").value(2))
        .andExpect(jsonPath("$.totalPages").value(2));
  }

  @Test
  void capsPageSizeAtOneHundred() throws Exception {
    mockMvc
        .perform(get("/api/projects").param("size", "5000").with(as(ana)))
        .andExpect(jsonPath("$.size").value(100));
  }

  @Test
  void rejectsSortingByNonWhitelistedFields() throws Exception {
    mockMvc
        .perform(get("/api/projects").param("sort", "owner.passwordHash").with(as(ana)))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.type", endsWith("/invalid-parameter")));
  }

  @Test
  void otherUsersProjectsAreNotFound() throws Exception {
    String id = create(ana, "Bookstore");

    mockMvc.perform(get("/api/projects/" + id).with(as(luis))).andExpect(status().isNotFound());
    mockMvc.perform(delete("/api/projects/" + id).with(as(luis))).andExpect(status().isNotFound());
  }

  @Test
  void updatesProjectAndSettings() throws Exception {
    String id = create(ana, "Bookstore");

    mockMvc
        .perform(json(put("/api/projects/" + id), "{\"name\": \"Library\"}").with(as(ana)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.name").value("Library"));
    mockMvc
        .perform(
            json(
                    put("/api/projects/" + id + "/settings"),
                    """
                    {"paginationStyle": "OFFSET", "responseEnvelope": "DATA_META",
                     "namingConvention": "SNAKE_CASE", "errorFormat": "SIMPLE",
                     "corsEnabled": true, "allowedOrigins": [], "defaultDelayMs": 100}
                    """)
                .with(as(ana)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.settings.paginationStyle").value("OFFSET"));
  }

  @Test
  void neverReturnsAuthSecrets() throws Exception {
    String id = create(ana, "Bookstore");
    String secret = "s".repeat(32);

    String response =
        mockMvc
            .perform(
                json(
                        put("/api/projects/" + id + "/auth"),
                        "{\"type\": \"BEARER\", \"jwtSecret\": \"" + secret + "\"}")
                    .with(as(ana)))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.auth.jwtSecretConfigured").value(true))
            .andReturn()
            .getResponse()
            .getContentAsString();

    assertThat(response).doesNotContain(secret);
  }

  @Test
  void regeneratesPublicIdAndDeletes() throws Exception {
    String id = create(ana, "Bookstore");

    mockMvc
        .perform(post("/api/projects/" + id + "/public-id").with(as(ana)))
        .andExpect(status().isOk());
    mockMvc
        .perform(delete("/api/projects/" + id).with(as(ana)))
        .andExpect(status().isNoContent())
        .andExpect(content().string(""));
    mockMvc.perform(get("/api/projects/" + id).with(as(ana))).andExpect(status().isNotFound());
  }

  @Test
  void malformedIdIsBadRequest() throws Exception {
    mockMvc
        .perform(get("/api/projects/not-a-uuid").with(as(ana)))
        .andExpect(status().isBadRequest());
  }
}
