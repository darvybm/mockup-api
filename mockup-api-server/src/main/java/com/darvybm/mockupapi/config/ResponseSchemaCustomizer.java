package com.darvybm.mockupapi.config;

import com.darvybm.mockupapi.dto.response.UserResponse;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.media.Schema;
import java.lang.reflect.RecordComponent;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import org.jspecify.annotations.Nullable;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.type.filter.AssignableTypeFilter;
import org.springframework.stereotype.Component;
import org.springframework.util.ClassUtils;

/**
 * Describes response bodies exactly. Response DTOs always serialize every field, so each one is
 * listed as required; fields annotated {@link Nullable} may hold {@code null} and are published
 * with the {@code null} type. Without this, every response field would look optional to clients
 * that generate code from the document.
 *
 * <p>Request DTOs are left alone: their required fields come from the validation annotations.
 */
@Component
public class ResponseSchemaCustomizer implements OpenApiCustomizer {

  private static final String NULL_TYPE = "null";

  /** Response records by simple name, which is also the name of their OpenAPI schema. */
  private final Map<String, Class<?>> responseTypes = findResponseRecords();

  @Override
  public void customise(OpenAPI openApi) {
    if (openApi.getComponents() == null || openApi.getComponents().getSchemas() == null) {
      return;
    }
    openApi
        .getComponents()
        .getSchemas()
        .forEach((name, schema) -> responseType(name).ifPresent(type -> describe(schema, type)));
  }

  private Optional<Class<?>> responseType(String schemaName) {
    Class<?> exact = responseTypes.get(schemaName);
    if (exact != null) {
      return Optional.of(exact);
    }
    // Generic records get their type argument appended: PageResponse<UserResponse> becomes
    // "PageResponseUserResponse".
    return responseTypes.entrySet().stream()
        .filter(entry -> entry.getValue().getTypeParameters().length > 0)
        .filter(entry -> schemaName.startsWith(entry.getKey()))
        .<Class<?>>map(Map.Entry::getValue)
        .findFirst();
  }

  private static void describe(Schema<?> schema, Class<?> type) {
    Map<String, Schema> properties = schema.getProperties();
    if (properties == null) {
      return;
    }
    List<String> required = new ArrayList<>();
    for (RecordComponent component : type.getRecordComponents()) {
      Schema<?> property = properties.get(component.getName());
      if (property == null) {
        continue;
      }
      required.add(component.getName());
      if (component.getAnnotatedType().isAnnotationPresent(Nullable.class)) {
        allowNull(property);
      }
    }
    schema.setRequired(required);
  }

  /** OpenAPI 3.1 expresses nullability as an extra {@code null} type. */
  private static void allowNull(Schema<?> property) {
    Set<String> types = new LinkedHashSet<>();
    if (property.getTypes() != null) {
      types.addAll(property.getTypes());
    } else if (property.getType() != null) {
      types.add(property.getType());
    }
    types.add(NULL_TYPE);
    property.setTypes(types);
  }

  private static Map<String, Class<?>> findResponseRecords() {
    ClassPathScanningCandidateComponentProvider scanner =
        new ClassPathScanningCandidateComponentProvider(false);
    scanner.addIncludeFilter(new AssignableTypeFilter(Record.class));

    Map<String, Class<?>> types = new TreeMap<>();
    ClassLoader classLoader = ResponseSchemaCustomizer.class.getClassLoader();
    for (BeanDefinition candidate :
        scanner.findCandidateComponents(UserResponse.class.getPackageName())) {
      String className = candidate.getBeanClassName();
      if (className != null) {
        Class<?> type = ClassUtils.resolveClassName(className, classLoader);
        types.put(type.getSimpleName(), type);
      }
    }
    return types;
  }
}
