package com.darvybm.mockupapi.engine;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.head;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.request.EndpointRequest;
import com.darvybm.mockupapi.dto.request.ProjectRequest;
import com.darvybm.mockupapi.dto.request.ProjectSettingsRequest;
import com.darvybm.mockupapi.dto.request.ResponseRequest;
import com.darvybm.mockupapi.dto.request.RuleRequest;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.AuthMode;
import com.darvybm.mockupapi.model.enums.AuthType;
import com.darvybm.mockupapi.model.enums.ErrorFormat;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import com.darvybm.mockupapi.model.enums.NamingConvention;
import com.darvybm.mockupapi.model.enums.PaginationStyle;
import com.darvybm.mockupapi.model.enums.ResponseEnvelope;
import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.MockEndpointRepository;
import com.darvybm.mockupapi.repository.UserRepository;
import com.darvybm.mockupapi.service.MockEndpointService;
import com.darvybm.mockupapi.service.ProjectService;
import com.darvybm.mockupapi.support.IntegrationTest;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.event.ApplicationEvents;
import org.springframework.test.context.event.RecordApplicationEvents;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

@IntegrationTest
@AutoConfigureMockMvc
@Transactional
@RecordApplicationEvents
class MockEngineIntegrationTest {

  private static final String JWT_SECRET = "integration-test-secret-of-32-bytes";

  @TestConfiguration
  static class RecordingSleeperConfig {

    @Bean
    @Primary
    RecordingSleeper recordingSleeper() {
      return new RecordingSleeper();
    }
  }

  /** Records requested delays instead of sleeping. */
  static class RecordingSleeper implements Sleeper {

    final List<Duration> delays = new ArrayList<>();

    @Override
    public void sleep(Duration duration) {
      delays.add(duration);
    }
  }

  @Autowired private MockMvc mockMvc;
  @Autowired private ProjectService projectService;
  @Autowired private MockEndpointService endpointService;
  @Autowired private MockEndpointRepository endpointRepository;
  @Autowired private UserRepository userRepository;
  @Autowired private RecordingSleeper sleeper;
  @Autowired private ApplicationEvents events;

  private User owner;
  private UUID projectId;
  private String base;

  @BeforeEach
  void setUp() {
    sleeper.delays.clear();
    owner =
        userRepository.saveAndFlush(
            new User("Ana", "ana", "ana@example.com", "{noop}unused", UserRole.USER));
    var project = projectService.create(new ProjectRequest("Bookstore", null), owner);
    projectId = project.id();
    base = "/m/" + project.publicId();
  }

  private static ResponseRequest response(
      String name, boolean isDefault, int status, String body, List<RuleRequest> rules) {
    return new ResponseRequest(
        name,
        isDefault,
        1,
        null,
        status,
        "application/json",
        Map.of("X-Mock", name),
        body,
        false,
        0,
        0,
        0,
        null,
        rules);
  }

  private UUID endpoint(HttpMethod method, String path, ResponseRequest... responses) {
    return endpointService
        .create(
            projectId,
            new EndpointRequest(
                "E " + path, null, method, path, true, null, null, List.of(responses)),
            owner)
        .id();
  }

  private UUID endpoint(HttpMethod method, String path, String body) {
    return endpoint(method, path, response("Default", true, 200, body, null));
  }

  private void settings(ErrorFormat format, boolean cors, List<String> origins) {
    projectService.updateSettings(
        projectId,
        new ProjectSettingsRequest(
            PaginationStyle.PAGE,
            ResponseEnvelope.NONE,
            NamingConvention.CAMEL_CASE,
            format,
            cors,
            origins,
            0),
        owner);
  }

  @Test
  void servesDefaultResponseWithItsHeaders() throws Exception {
    endpoint(HttpMethod.GET, "/books", "[{\"id\": 1}]");

    mockMvc
        .perform(get(base + "/books"))
        .andExpect(status().isOk())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
        .andExpect(header().string("X-Mock", "Default"))
        .andExpect(jsonPath("$[0].id").value(1));
  }

  @Test
  void prefersLiteralRoutesOverParameters() throws Exception {
    endpoint(HttpMethod.GET, "/books/{id}", "{\"kind\": \"by-id\"}");
    endpoint(HttpMethod.GET, "/books/featured", "{\"kind\": \"featured\"}");

    mockMvc.perform(get(base + "/books/featured")).andExpect(jsonPath("$.kind").value("featured"));
    mockMvc.perform(get(base + "/books/42")).andExpect(jsonPath("$.kind").value("by-id"));
  }

  @Test
  void selectsConditionalResponsesByHeaderAndBody() throws Exception {
    endpoint(
        HttpMethod.POST,
        "/login",
        response("Default", true, 200, "{\"token\": \"t\"}", null),
        response(
            "Locked",
            false,
            423,
            "{\"error\": \"locked\"}",
            List.of(new RuleRequest(RuleSource.BODY, "$.user", RuleOperator.EQUALS, "blocked"))),
        response(
            "Teapot",
            false,
            418,
            "{}",
            List.of(new RuleRequest(RuleSource.HEADER, "X-Brew", RuleOperator.EXISTS, null))));

    mockMvc
        .perform(
            post(base + "/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"user\": \"blocked\"}"))
        .andExpect(status().is(423));
    mockMvc.perform(post(base + "/login").header("X-Brew", "yes")).andExpect(status().is(418));
    mockMvc
        .perform(
            post(base + "/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"user\": \"ana\"}"))
        .andExpect(status().isOk());
  }

  @Test
  void unknownPathAndProjectReturnProblemDetails() throws Exception {
    endpoint(HttpMethod.GET, "/books", "[]");

    mockMvc
        .perform(get(base + "/authors"))
        .andExpect(status().isNotFound())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
        .andExpect(jsonPath("$.instance").value(base + "/authors"));
    mockMvc
        .perform(get("/m/zzzzzzzz/books"))
        .andExpect(status().isNotFound())
        .andExpect(jsonPath("$.detail").value("No mock API exists at this address"));
  }

  @Test
  void wrongMethodReturnsMethodNotAllowedWithAllowHeader() throws Exception {
    endpoint(HttpMethod.GET, "/books", "[]");
    endpoint(HttpMethod.POST, "/books", "{}");

    mockMvc
        .perform(delete(base + "/books"))
        .andExpect(status().isMethodNotAllowed())
        .andExpect(header().string(HttpHeaders.ALLOW, "GET, HEAD, POST"));
  }

  @Test
  void usesSimpleErrorFormatWhenConfigured() throws Exception {
    settings(ErrorFormat.SIMPLE, true, List.of());

    mockMvc
        .perform(get(base + "/missing"))
        .andExpect(status().isNotFound())
        .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
        .andExpect(jsonPath("$.status").value(404))
        .andExpect(jsonPath("$.error").value("Not Found"))
        .andExpect(jsonPath("$.message").value("No endpoint matches this path"));
  }

  @Test
  void enforcesProjectApiKeyUnlessEndpointIsPublic() throws Exception {
    projectService.updateAuth(
        projectId,
        new AuthSettingsRequest(AuthType.API_KEY, "X-Api-Key", "demo-key", null, null, null),
        owner);
    endpoint(HttpMethod.GET, "/books", "[]");
    endpointService.create(
        projectId,
        new EndpointRequest(
            "Health",
            null,
            HttpMethod.GET,
            "/health",
            true,
            null,
            AuthMode.NONE,
            List.of(response("Default", true, 200, "{}", null))),
        owner);

    mockMvc.perform(get(base + "/books")).andExpect(status().isUnauthorized());
    mockMvc
        .perform(get(base + "/books").header("X-Api-Key", "demo-key"))
        .andExpect(status().isOk());
    mockMvc.perform(get(base + "/health")).andExpect(status().isOk());
  }

  @Test
  void enforcesTheEndpointOwnAuthenticationOverTheProjectOne() throws Exception {
    projectService.updateAuth(
        projectId,
        new AuthSettingsRequest(AuthType.API_KEY, "X-Api-Key", "demo-key", null, null, null),
        owner);
    endpointService.create(
        projectId,
        new EndpointRequest(
            "Admin",
            null,
            HttpMethod.GET,
            "/admin",
            true,
            null,
            AuthMode.CUSTOM,
            new AuthSettingsRequest(AuthType.BASIC, null, null, null, "root", "s3cret"),
            List.of(response("Default", true, 200, "{}", null))),
        owner);
    String basic =
        "Basic "
            + Base64.getEncoder().encodeToString("root:s3cret".getBytes(StandardCharsets.UTF_8));

    mockMvc
        .perform(get(base + "/admin").header("X-Api-Key", "demo-key"))
        .andExpect(status().isUnauthorized())
        .andExpect(header().exists("WWW-Authenticate"));
    mockMvc.perform(get(base + "/admin").header("Authorization", basic)).andExpect(status().isOk());
  }

  @Test
  void acceptsValidBearerTokens() throws Exception {
    projectService.updateAuth(
        projectId,
        new AuthSettingsRequest(AuthType.BEARER, null, null, JWT_SECRET, null, null),
        owner);
    endpoint(HttpMethod.GET, "/me", "{}");
    String token =
        Jwts.builder()
            .subject("ana")
            .expiration(Date.from(Instant.now().plusSeconds(60)))
            .signWith(Keys.hmacShaKeyFor(JWT_SECRET.getBytes(StandardCharsets.UTF_8)))
            .compact();

    mockMvc
        .perform(get(base + "/me"))
        .andExpect(status().isUnauthorized())
        .andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
    mockMvc
        .perform(get(base + "/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
        .andExpect(status().isOk());
  }

  @Test
  void expiredEndpointsAreGoneAndDisabledOnesAreMissing() throws Exception {
    UUID expired = endpoint(HttpMethod.GET, "/old", "{}");
    UUID disabled = endpoint(HttpMethod.GET, "/off", "{}");
    endpointRepository.findById(expired).orElseThrow().setExpiresAt(Instant.now().minusSeconds(1));
    endpointService.setEnabled(projectId, disabled, false, owner);
    endpointRepository.flush();

    mockMvc.perform(get(base + "/old")).andExpect(status().isGone());
    mockMvc.perform(get(base + "/off")).andExpect(status().isNotFound());
  }

  @Test
  void answersCorsPreflightAndAddsCorsHeaders() throws Exception {
    endpoint(HttpMethod.GET, "/books", "[]");

    mockMvc
        .perform(
            options(base + "/books")
                .header(HttpHeaders.ORIGIN, "https://app.example.com")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
        .andExpect(status().isNoContent())
        .andExpect(
            header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://app.example.com"))
        .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, "GET"));
    mockMvc
        .perform(get(base + "/books").header(HttpHeaders.ORIGIN, "https://app.example.com"))
        .andExpect(
            header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "https://app.example.com"));
  }

  @Test
  void appliesDelayAndSimulatedFailures() throws Exception {
    endpoint(
        HttpMethod.GET,
        "/slow",
        new ResponseRequest(
            "Slow",
            true,
            0,
            null,
            200,
            "application/json",
            null,
            "{}",
            false,
            750,
            750,
            100,
            503,
            null));

    mockMvc
        .perform(get(base + "/slow"))
        .andExpect(status().isServiceUnavailable())
        .andExpect(jsonPath("$.detail").value("Simulated failure"));
    assertThat(sleeper.delays).containsExactly(Duration.ofMillis(750));
  }

  @Test
  void headRequestsReturnNoBody() throws Exception {
    endpoint(HttpMethod.GET, "/books", "[1, 2, 3]");

    mockMvc
        .perform(head(base + "/books"))
        .andExpect(status().isOk())
        .andExpect(content().string(""));
  }

  @Test
  void rejectsBodiesLargerThanOneMegabyte() throws Exception {
    endpoint(HttpMethod.POST, "/upload", "{}");
    byte[] large = new byte[1024 * 1024 + 1];

    mockMvc.perform(post(base + "/upload").content(large)).andExpect(status().is(413));
  }

  @Test
  void mockResponsesCreateNoSessionAndCarryNoUiHeaders() throws Exception {
    endpoint(HttpMethod.GET, "/books", "[]");

    mockMvc
        .perform(get(base + "/books"))
        .andExpect(header().doesNotExist(HttpHeaders.SET_COOKIE))
        .andExpect(header().doesNotExist("Content-Security-Policy"));
  }

  @Test
  void publishesAnEventForEveryHandledRequest() throws Exception {
    UUID endpointId = endpoint(HttpMethod.GET, "/books", "[]");

    mockMvc.perform(get(base + "/books?page=2"));

    assertThat(events.stream(MockRequestHandledEvent.class))
        .singleElement()
        .satisfies(event -> {
          assertThat(event.projectId()).isEqualTo(projectId);
          assertThat(event.endpointId()).isEqualTo(endpointId);
          assertThat(event.method()).isEqualTo("GET");
          assertThat(event.path()).isEqualTo("/books");
          assertThat(event.status()).isEqualTo(200);
        });
  }
}
