package com.darvybm.mockupapi.repository;

import com.darvybm.mockupapi.model.entity.RequestLog;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.springframework.data.jpa.domain.Specification;

/**
 * What the inspector looks for in a project's requests; every criterion is optional.
 *
 * @param from handled at or after
 * @param to handled before
 * @param endpointId answered by this endpoint
 * @param unmatched answered without an endpoint (404, 405 and other engine errors)
 * @param responseId answered with this response
 * @param text found, ignoring case, in the path, query, headers or bodies
 */
public record RequestLogFilter(
    @Nullable Instant from,
    @Nullable Instant to,
    @Nullable UUID endpointId,
    boolean unmatched,
    @Nullable UUID responseId,
    @Nullable String text) {

  public Specification<RequestLog> forProject(UUID projectId) {
    return (root, query, builder) -> {
      List<Predicate> predicates = new ArrayList<>();
      predicates.add(builder.equal(root.get("projectId"), projectId));
      if (from != null) {
        predicates.add(builder.greaterThanOrEqualTo(root.get("handledAt"), from));
      }
      if (to != null) {
        predicates.add(builder.lessThan(root.get("handledAt"), to));
      }
      if (unmatched) {
        predicates.add(builder.isNull(root.get("endpointId")));
      } else if (endpointId != null) {
        predicates.add(builder.equal(root.get("endpointId"), endpointId));
      }
      if (responseId != null) {
        predicates.add(builder.equal(root.get("responseId"), responseId));
      }
      if (text != null && !text.isBlank()) {
        String pattern = "%" + escape(text.strip().toLowerCase(Locale.ROOT)) + "%";
        predicates.add(
            builder.or(
                List.of(
                        "path",
                        "query",
                        "requestHeaders",
                        "requestBody",
                        "responseHeaders",
                        "responseBody")
                    .stream()
                    .map(field -> builder.like(builder.lower(root.get(field)), pattern, '\\'))
                    .toArray(Predicate[]::new)));
      }
      return builder.and(predicates.toArray(Predicate[]::new));
    };
  }

  private static String escape(String text) {
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
  }
}
