package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.engine.Resolution.ProjectContext;
import com.darvybm.mockupapi.engine.Resolution.ResponsePlan;
import com.darvybm.mockupapi.model.entity.AuthSettings;
import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.entity.Project;
import com.darvybm.mockupapi.repository.MockEndpointRepository;
import com.darvybm.mockupapi.repository.ProjectRepository;
import java.time.Clock;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Resolves a request within a short read-only transaction: project, endpoint, authentication and
 * response selection. It never waits; latency is applied by the caller once the transaction ended.
 */
@Component
@RequiredArgsConstructor
public class MockResolver {

  private final ProjectRepository projectRepository;
  private final MockEndpointRepository endpointRepository;
  private final RouteMatcher routeMatcher;
  private final AuthVerifier authVerifier;
  private final ResponseSelector responseSelector;
  private final ChaosSimulator chaosSimulator;
  private final Clock clock;

  @Transactional(readOnly = true)
  public Resolution resolve(String publicId, IncomingRequest request) {
    Project project = projectRepository.findByPublicId(publicId).orElse(null);
    if (project == null) {
      return new Resolution.ProjectNotFound();
    }
    ProjectContext context = context(project);
    List<MockEndpoint> endpoints =
        endpointRepository.findAllByProjectIdAndEnabledTrue(project.getId());

    if (isPreflight(context, request)) {
      return preflight(context, endpoints, request);
    }

    return switch (routeMatcher.match(endpoints, request.method(), request.path())) {
      case RouteMatch.NotFound notFound ->
          new Resolution.Rejected(context, 404, "No endpoint matches this path", new HttpHeaders());
      case RouteMatch.MethodNotAllowed notAllowed -> methodNotAllowed(context, notAllowed);
      case RouteMatch.Matched matched -> respond(project, context, matched, request);
    };
  }

  private Resolution respond(
      Project project,
      ProjectContext context,
      RouteMatch.Matched matched,
      IncomingRequest request) {
    MockEndpoint endpoint = matched.endpoint();
    if (endpoint.isExpired(clock.instant())) {
      return new Resolution.Rejected(context, 410, "This endpoint has expired", new HttpHeaders());
    }
    AuthSettings auth =
        switch (endpoint.getAuthMode()) {
          case INHERIT -> project.getAuth();
          case CUSTOM -> endpoint.getAuth();
          case NONE -> null;
        };
    if (auth != null) {
      var rejection = authVerifier.verify(auth, request);
      if (rejection.isPresent()) {
        HttpHeaders headers = new HttpHeaders();
        if (rejection.get().challenge() != null) {
          headers.set(HttpHeaders.WWW_AUTHENTICATE, rejection.get().challenge());
        }
        return new Resolution.Rejected(context, 401, rejection.get().message(), headers);
      }
    }

    EndpointResponse response =
        responseSelector.select(endpoint, new RequestContext(request, matched.pathParams()));
    ResponsePlan plan =
        new ResponsePlan(
            response.getStatusCode(),
            response.getContentType(),
            new LinkedHashMap<>(response.getHeaders()),
            response.getBody(),
            chaosSimulator.delay(response, project.getSettings()),
            chaosSimulator.shouldFail(response),
            response.getFailureStatusCode());
    return new Resolution.Respond(context, endpoint.getId(), response.getId(), plan);
  }

  private Resolution preflight(
      ProjectContext context, List<MockEndpoint> endpoints, IncomingRequest request) {
    String requestedMethod = request.headers().getFirst(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD);
    return switch (routeMatcher.match(endpoints, requestedMethod, request.path())) {
      case RouteMatch.NotFound notFound ->
          new Resolution.Rejected(context, 404, "No endpoint matches this path", new HttpHeaders());
      case RouteMatch.MethodNotAllowed notAllowed ->
          new Resolution.Preflight(context, notAllowed.allowedMethods());
      case RouteMatch.Matched matched -> new Resolution.Preflight(context, Set.of(requestedMethod));
    };
  }

  private static Resolution methodNotAllowed(
      ProjectContext context, RouteMatch.MethodNotAllowed notAllowed) {
    HttpHeaders headers = new HttpHeaders();
    headers.set(HttpHeaders.ALLOW, String.join(", ", notAllowed.allowedMethods()));
    return new Resolution.Rejected(
        context, 405, "This path does not support the requested method", headers);
  }

  private static boolean isPreflight(ProjectContext context, IncomingRequest request) {
    return context.corsEnabled()
        && "OPTIONS".equals(request.method())
        && request.headers().getOrigin() != null
        && request.headers().getFirst(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD) != null;
  }

  private static ProjectContext context(Project project) {
    return new ProjectContext(
        project.getId(),
        project.getSettings().getErrorFormat(),
        project.getSettings().isCorsEnabled(),
        List.copyOf(project.getSettings().getAllowedOrigins()));
  }
}
