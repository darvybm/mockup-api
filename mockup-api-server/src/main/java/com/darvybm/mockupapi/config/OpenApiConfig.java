package com.darvybm.mockupapi.config;

import com.darvybm.mockupapi.controller.api.ProblemResponses;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.media.ArraySchema;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import java.util.Map;
import java.util.TreeSet;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** OpenAPI description of the management API, rendered by Swagger UI. */
@Configuration
public class OpenApiConfig {

  static final String PROBLEM_SCHEMA = "ProblemDetail";
  static final String PROBLEM_MEDIA_TYPE = "application/problem+json";

  private static final Map<Integer, String> ERROR_DESCRIPTIONS =
      Map.of(
          400, "Invalid request: malformed body, invalid fields or parameters",
          401, "Not signed in",
          403, "Not allowed, or missing CSRF token on an unsafe request",
          404, "Not found, or owned by another user",
          409, "Conflicts with existing data or a concurrent change",
          422, "Valid request that breaks a business rule");

  @Bean
  public OpenAPI managementOpenApi() {
    return new OpenAPI()
        .info(
            new Info()
                .title("MockupAPI management API")
                .version("0.1.0")
                .description(
                    "Manage projects, mock endpoints and users. Sign in with POST /api/auth/login:"
                        + " later requests use the session cookie, and unsafe requests must send"
                        + " the XSRF-TOKEN cookie value in the X-XSRF-TOKEN header. Swagger UI"
                        + " does both.")
                .license(new License().name("MIT")))
        .components(
            new Components()
                .addSchemas(PROBLEM_SCHEMA, problemDetailSchema())
                .addSecuritySchemes(
                    "session",
                    new SecurityScheme()
                        .type(SecurityScheme.Type.APIKEY)
                        .in(SecurityScheme.In.COOKIE)
                        .name("JSESSIONID")
                        .description("Session cookie obtained from POST /api/auth/login")))
        .addSecurityItem(new SecurityRequirement().addList("session"));
  }

  /** Adds the problem responses declared with {@link ProblemResponses}, plus 401 everywhere. */
  @Bean
  public OperationCustomizer problemResponsesCustomizer() {
    return (operation, handlerMethod) -> {
      TreeSet<Integer> statuses = new TreeSet<>();
      statuses.add(401);
      ProblemResponses declared = handlerMethod.getMethodAnnotation(ProblemResponses.class);
      if (declared != null) {
        for (int status : declared.value()) {
          statuses.add(status);
        }
      }
      Content content =
          new Content()
              .addMediaType(
                  PROBLEM_MEDIA_TYPE,
                  new MediaType()
                      .schema(new Schema<>().$ref("#/components/schemas/" + PROBLEM_SCHEMA)));
      statuses.forEach(status ->
          operation
              .getResponses()
              .addApiResponse(
                  String.valueOf(status),
                  new ApiResponse()
                      .description(ERROR_DESCRIPTIONS.getOrDefault(status, "Error"))
                      .content(content)));
      return operation;
    };
  }

  private static Schema<?> problemDetailSchema() {
    Schema<?> invalidField =
        new ObjectSchema()
            .addProperty("field", new StringSchema().example("name"))
            .addProperty("message", new StringSchema().example("must not be blank"));
    return new ObjectSchema()
        .description("RFC 9457 problem detail")
        .addProperty(
            "type",
            new StringSchema()
                .format("uri")
                .example("https://mockupapi.darvybm.com/problems/validation-error"))
        .addProperty("title", new StringSchema().example("Validation failed"))
        .addProperty("status", new IntegerSchema().example(400))
        .addProperty("detail", new StringSchema().example("The request contains 1 invalid field"))
        .addProperty("instance", new StringSchema().format("uri").example("/api/projects"))
        .addProperty(
            "errors",
            new ArraySchema().items(invalidField).description("Present on validation errors"))
        .addProperty(
            "traceId",
            new StringSchema().description("Present on unexpected errors").example("6f1c2a9e4b7d"));
  }
}
