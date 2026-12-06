package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.entity.MockEndpoint;
import java.util.Map;
import java.util.Set;

/** Outcome of matching a request path and method against a project's endpoints. */
public sealed interface RouteMatch {

  /** An endpoint handles the request; {@code pathParams} holds the decoded parameter values. */
  record Matched(MockEndpoint endpoint, Map<String, String> pathParams) implements RouteMatch {}

  /** The path exists, but only for other methods. */
  record MethodNotAllowed(Set<String> allowedMethods) implements RouteMatch {}

  /** No endpoint matches the path. */
  record NotFound() implements RouteMatch {}
}
