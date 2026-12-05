package com.darvybm.mockupapi.model.entity;

import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.model.enums.AuthType;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import com.darvybm.mockupapi.model.enums.UserRole;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

class EntityValidationTest {

  private static ValidatorFactory factory;
  private static Validator validator;

  @BeforeAll
  static void setUp() {
    factory = Validation.buildDefaultValidatorFactory();
    validator = factory.getValidator();
  }

  @AfterAll
  static void tearDown() {
    factory.close();
  }

  private static Set<String> violatedPaths(Object bean) {
    return validator.validate(bean).stream()
        .map(ConstraintViolation::getPropertyPath)
        .map(Object::toString)
        .collect(Collectors.toSet());
  }

  private static User user() {
    return new User("Ana Rodríguez", "ana", "ana@example.com", "$2a$10$hash", UserRole.USER);
  }

  private static MockEndpoint endpointWithDefault() {
    MockEndpoint endpoint = new MockEndpoint("List books", HttpMethod.GET, "/books");
    endpoint.setProject(new Project(user(), "Bookstore", null));
    EndpointResponse response = new EndpointResponse("OK", true, 200);
    response.setBody("[]");
    endpoint.addResponse(response);
    return endpoint;
  }

  @Nested
  class UserRules {

    @Test
    void normalizesUsernameAndEmail() {
      User user = new User(" Ana ", " Ana.R ", " Ana@Example.COM ", "hash", UserRole.USER);

      assertThat(user.getName()).isEqualTo("Ana");
      assertThat(user.getUsername()).isEqualTo("ana.r");
      assertThat(user.getEmail()).isEqualTo("ana@example.com");
    }

    @Test
    void rejectsInvalidUsernameAndEmail() {
      User user = user();
      user.setUsername("a b");
      user.setEmail("not-an-email");

      assertThat(violatedPaths(user)).contains("username", "email");
    }
  }

  @Nested
  class ProjectRules {

    @Test
    void generatesValidPublicId() {
      Project project = new Project(user(), "Bookstore", "Sample store");

      assertThat(project.getPublicId()).matches("^[a-z0-9]{8}$");
      assertThat(violatedPaths(project)).isEmpty();
    }

    @Test
    void regeneratesPublicId() {
      Project project = new Project(user(), "Bookstore", null);
      String previous = project.getPublicId();

      project.regeneratePublicId();

      assertThat(project.getPublicId()).isNotEqualTo(previous).matches("^[a-z0-9]{8}$");
    }

    @Test
    void rejectsInvalidAllowedOrigin() {
      Project project = new Project(user(), "Bookstore", null);
      project.getSettings().getAllowedOrigins().add("not an origin");

      assertThat(violatedPaths(project))
          .anyMatch(path -> path.startsWith("settings.allowedOrigins"));
    }

    @Test
    void bearerAuthRequiresLongSecret() {
      Project project = new Project(user(), "Bookstore", null);
      project.getAuth().setType(AuthType.BEARER);
      project.getAuth().setJwtSecret("too-short");

      assertThat(violatedPaths(project)).contains("auth.jwtSecret");

      project.getAuth().setJwtSecret("x".repeat(32));
      assertThat(violatedPaths(project)).isEmpty();
    }

    @Test
    void apiKeyAuthRequiresHeaderAndValue() {
      Project project = new Project(user(), "Bookstore", null);
      project.getAuth().setType(AuthType.API_KEY);

      assertThat(violatedPaths(project)).contains("auth.apiKeyHeader");
    }
  }

  @Nested
  class EndpointRules {

    @Test
    void acceptsEndpointWithSingleDefaultResponse() {
      assertThat(violatedPaths(endpointWithDefault())).isEmpty();
    }

    @Test
    void rejectsEndpointWithoutDefaultResponse() {
      MockEndpoint endpoint = new MockEndpoint("List books", HttpMethod.GET, "/books");
      endpoint.setProject(new Project(user(), "Bookstore", null));

      assertThat(violatedPaths(endpoint)).contains("responses");
    }

    @Test
    void rejectsEndpointWithTwoDefaultResponses() {
      MockEndpoint endpoint = endpointWithDefault();
      endpoint.addResponse(new EndpointResponse("Also default", true, 200));

      assertThat(violatedPaths(endpoint)).contains("responses");
    }

    @Test
    void rejectsInvalidPathTemplate() {
      MockEndpoint endpoint = endpointWithDefault();
      endpoint.setPathTemplate("books/");

      assertThat(violatedPaths(endpoint)).contains("pathTemplate");
    }
  }

  @Nested
  class ResponseRules {

    private EndpointResponse response() {
      EndpointResponse response = new EndpointResponse("OK", true, 200);
      endpointWithDefault().addResponse(response);
      return response;
    }

    @Test
    void rejectsInvalidStatusCode() {
      EndpointResponse response = response();
      response.setStatusCode(600);

      assertThat(violatedPaths(response)).contains("statusCode");
    }

    @Test
    void rejectsInvertedDelayRange() {
      EndpointResponse response = response();
      response.setDelayMinMs(500);
      response.setDelayMaxMs(100);

      assertThat(violatedPaths(response)).contains("delayMinMs");
    }

    @Test
    void rejectsInvalidJsonBodyForJsonContentType() {
      EndpointResponse response = response();
      response.setBody("{ not json");

      assertThat(violatedPaths(response)).contains("body");
    }

    @Test
    void skipsJsonCheckForTemplatedBody() {
      EndpointResponse response = response();
      response.setTemplated(true);
      response.setBody("{ \"id\": {{request.path.id}} }");

      assertThat(violatedPaths(response)).isEmpty();
    }

    @Test
    void acceptsAnyBodyForNonJsonContentType() {
      EndpointResponse response = response();
      response.setContentType("text/plain");
      response.setBody("{ not json");

      assertThat(violatedPaths(response)).isEmpty();
    }

    @Test
    void defaultResponseCannotHaveRules() {
      EndpointResponse response = response();
      response.addRule(new ResponseRule(RuleSource.HEADER, "X-Role", RuleOperator.EQUALS, "admin"));

      assertThat(violatedPaths(response)).contains("rules");
    }

    @Test
    void conditionalResponseNeedsRules() {
      EndpointResponse response = response();
      response.setDefaultResponse(false);

      assertThat(violatedPaths(response)).contains("rules");
    }

    @Test
    void rejectsInvalidHeaderName() {
      EndpointResponse response = response();
      response.getHeaders().put("Bad Header", "value");

      assertThat(violatedPaths(response)).anyMatch(path -> path.startsWith("headers"));
    }
  }

  @Nested
  class RuleRules {

    private ResponseRule rule(RuleSource source, String key, RuleOperator op, String value) {
      return new ResponseRule(source, key, op, value);
    }

    @Test
    void acceptsValidRules() {
      assertThat(violatedPaths(rule(RuleSource.HEADER, "X-Role", RuleOperator.EQUALS, "admin")))
          .doesNotContain("value", "key");
      assertThat(violatedPaths(rule(RuleSource.BODY, "$.user.email", RuleOperator.EXISTS, null)))
          .doesNotContain("value", "key");
      assertThat(violatedPaths(rule(RuleSource.QUERY, "q", RuleOperator.REGEX, "^ab+c$")))
          .doesNotContain("value", "key");
    }

    @Test
    void requiresValueForComparisonOperators() {
      assertThat(violatedPaths(rule(RuleSource.QUERY, "page", RuleOperator.EQUALS, null)))
          .contains("value");
    }

    @Test
    void rejectsValueForExistenceOperators() {
      assertThat(violatedPaths(rule(RuleSource.HEADER, "X-Role", RuleOperator.EXISTS, "admin")))
          .contains("value");
    }

    @Test
    void rejectsInvalidRegex() {
      assertThat(violatedPaths(rule(RuleSource.QUERY, "q", RuleOperator.REGEX, "([a-z")))
          .contains("value");
    }

    @Test
    void rejectsInvalidJsonPathForBodyRules() {
      assertThat(violatedPaths(rule(RuleSource.BODY, "user.email", RuleOperator.EXISTS, null)))
          .contains("key");
    }
  }
}
