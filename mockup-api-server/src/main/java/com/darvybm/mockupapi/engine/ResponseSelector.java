package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.enums.MatchMode;
import java.util.Comparator;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Chooses the response for a request: the first conditional response (by ascending priority) whose
 * rules match, or the default response otherwise.
 */
@Component
@RequiredArgsConstructor
public class ResponseSelector {

  private final RuleEvaluator ruleEvaluator;

  public EndpointResponse select(MockEndpoint endpoint, RequestContext context) {
    return endpoint.getResponses().stream()
        .filter(response -> !response.isDefaultResponse())
        .sorted(
            Comparator.comparingInt(EndpointResponse::getPriority)
                .thenComparing(EndpointResponse::getName))
        .filter(response -> matches(response, context))
        .findFirst()
        .orElseGet(() -> defaultResponse(endpoint));
  }

  private boolean matches(EndpointResponse response, RequestContext context) {
    return response.getMatchMode() == MatchMode.ALL
        ? response.getRules().stream().allMatch(rule -> ruleEvaluator.matches(rule, context))
        : response.getRules().stream().anyMatch(rule -> ruleEvaluator.matches(rule, context));
  }

  private static EndpointResponse defaultResponse(MockEndpoint endpoint) {
    return endpoint.getResponses().stream()
        .filter(EndpointResponse::isDefaultResponse)
        .findFirst()
        .orElseThrow(
            () -> new IllegalStateException("Endpoint " + endpoint.getId() + " has no default"));
  }
}
