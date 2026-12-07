package com.darvybm.mockupapi.mapper;

import com.darvybm.mockupapi.dto.request.EndpointRequest;
import com.darvybm.mockupapi.dto.request.ResponseRequest;
import com.darvybm.mockupapi.dto.request.RuleRequest;
import com.darvybm.mockupapi.dto.response.EndpointDetailResponse;
import com.darvybm.mockupapi.dto.response.EndpointResponseDto;
import com.darvybm.mockupapi.dto.response.EndpointSummaryResponse;
import com.darvybm.mockupapi.dto.response.ResponseRuleDto;
import com.darvybm.mockupapi.model.entity.AuthSettings;
import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.entity.ResponseRule;
import com.darvybm.mockupapi.model.enums.AuthMode;
import com.darvybm.mockupapi.model.enums.MatchMode;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

@Component
public class MockEndpointMapper {

  private static final int DEFAULT_FAILURE_STATUS = 503;

  public EndpointSummaryResponse toSummary(MockEndpoint endpoint) {
    return new EndpointSummaryResponse(
        endpoint.getId(),
        endpoint.getName(),
        endpoint.getMethod(),
        endpoint.getPathTemplate(),
        endpoint.isEnabled(),
        endpoint.getExpiresAt(),
        endpoint.getResponseCount(),
        endpoint.getUpdatedAt());
  }

  public EndpointDetailResponse toDetail(MockEndpoint endpoint) {
    return new EndpointDetailResponse(
        endpoint.getId(),
        endpoint.getProject().getId(),
        endpoint.getName(),
        endpoint.getDescription(),
        endpoint.getMethod(),
        endpoint.getPathTemplate(),
        endpoint.isEnabled(),
        endpoint.getExpiresAt(),
        endpoint.getAuthMode(),
        endpoint.getAuthMode() == AuthMode.CUSTOM
            ? AuthSettingsMapping.toResponse(endpoint.getAuth())
            : null,
        endpoint.getResponses().stream().map(this::toDto).toList(),
        endpoint.getCreatedAt(),
        endpoint.getUpdatedAt());
  }

  public MockEndpoint toEntity(EndpointRequest request) {
    MockEndpoint endpoint =
        new MockEndpoint(request.name(), request.method(), request.pathTemplate());
    apply(request, endpoint);
    return endpoint;
  }

  /** Overwrites the endpoint with the request, replacing all of its responses. */
  public void apply(EndpointRequest request, MockEndpoint endpoint) {
    endpoint.setName(request.name().strip());
    endpoint.setDescription(request.description());
    endpoint.setMethod(request.method());
    endpoint.setPathTemplate(request.pathTemplate());
    endpoint.setEnabled(request.enabled());
    endpoint.setExpiresAt(request.expiresAt());
    endpoint.setAuthMode(request.authMode() == null ? AuthMode.INHERIT : request.authMode());
    if (endpoint.getAuthMode() != AuthMode.CUSTOM) {
      // Credentials of a custom scheme are not kept once the endpoint stops using it.
      endpoint.setAuth(new AuthSettings());
    } else if (request.auth() != null) {
      AuthSettingsMapping.apply(request.auth(), endpoint.getAuth());
    }
    endpoint.clearResponses();
    request.responses().forEach(response -> endpoint.addResponse(toEntity(response)));
  }

  /** Creates a detached copy of an endpoint with a new name and path. */
  public MockEndpoint copy(MockEndpoint source, String name, String pathTemplate) {
    MockEndpoint copy = new MockEndpoint(name, source.getMethod(), pathTemplate);
    copy.setDescription(source.getDescription());
    copy.setEnabled(source.isEnabled());
    copy.setExpiresAt(source.getExpiresAt());
    copy.setAuthMode(source.getAuthMode());
    copy.setAuth(AuthSettingsMapping.copy(source.getAuth()));
    source.getResponses().forEach(response -> copy.addResponse(copy(response)));
    return copy;
  }

  private EndpointResponse toEntity(ResponseRequest request) {
    EndpointResponse response =
        new EndpointResponse(
            request.name().strip(), request.defaultResponse(), request.statusCode());
    response.setPriority(request.priority());
    response.setMatchMode(request.matchMode() == null ? MatchMode.ALL : request.matchMode());
    response.setContentType(request.contentType().strip());
    if (request.headers() != null) {
      response.getHeaders().putAll(request.headers());
    }
    response.setBody(request.body());
    response.setTemplated(request.templated());
    response.setDelayMinMs(request.delayMinMs());
    response.setDelayMaxMs(request.delayMaxMs());
    response.setFailureRate(request.failureRate());
    response.setFailureStatusCode(
        request.failureStatusCode() == null ? DEFAULT_FAILURE_STATUS : request.failureStatusCode());
    if (request.rules() != null) {
      request.rules().forEach(rule -> response.addRule(toEntity(rule)));
    }
    return response;
  }

  private ResponseRule toEntity(RuleRequest request) {
    String value = request.value() == null || request.value().isEmpty() ? null : request.value();
    return new ResponseRule(request.source(), request.key().strip(), request.operator(), value);
  }

  private EndpointResponse copy(EndpointResponse source) {
    EndpointResponse copy =
        new EndpointResponse(source.getName(), source.isDefaultResponse(), source.getStatusCode());
    copy.setPriority(source.getPriority());
    copy.setMatchMode(source.getMatchMode());
    copy.setContentType(source.getContentType());
    copy.getHeaders().putAll(source.getHeaders());
    copy.setBody(source.getBody());
    copy.setTemplated(source.isTemplated());
    copy.setDelayMinMs(source.getDelayMinMs());
    copy.setDelayMaxMs(source.getDelayMaxMs());
    copy.setFailureRate(source.getFailureRate());
    copy.setFailureStatusCode(source.getFailureStatusCode());
    source
        .getRules()
        .forEach(rule ->
            copy.addRule(
                new ResponseRule(
                    rule.getSource(), rule.getKey(), rule.getOperator(), rule.getValue())));
    return copy;
  }

  private EndpointResponseDto toDto(EndpointResponse response) {
    Map<String, String> headers = new LinkedHashMap<>(response.getHeaders());
    return new EndpointResponseDto(
        response.getId(),
        response.getName(),
        response.isDefaultResponse(),
        response.getPriority(),
        response.getMatchMode(),
        response.getStatusCode(),
        response.getContentType(),
        headers,
        response.getBody(),
        response.isTemplated(),
        response.getDelayMinMs(),
        response.getDelayMaxMs(),
        response.getFailureRate(),
        response.getFailureStatusCode(),
        response.getRules().stream().map(this::toDto).toList());
  }

  private ResponseRuleDto toDto(ResponseRule rule) {
    return new ResponseRuleDto(
        rule.getId(), rule.getSource(), rule.getKey(), rule.getOperator(), rule.getValue());
  }
}
