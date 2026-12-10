package com.darvybm.mockupapi.service;

import com.darvybm.mockupapi.dto.response.NameValue;
import com.darvybm.mockupapi.dto.response.RequestLogResponse;
import com.darvybm.mockupapi.dto.response.RequestLogSummaryResponse;
import com.darvybm.mockupapi.engine.MockRequestHandledEvent;
import com.darvybm.mockupapi.exception.ResourceNotFoundException;
import com.darvybm.mockupapi.model.entity.AuthSettings;
import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.entity.Project;
import com.darvybm.mockupapi.model.entity.RequestLog;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.repository.MockEndpointRepository;
import com.darvybm.mockupapi.repository.ProjectRepository;
import com.darvybm.mockupapi.repository.RequestLogFilter;
import com.darvybm.mockupapi.repository.RequestLogRepository;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.jspecify.annotations.Nullable;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * The inspector: records the requests each project's mock API answers, keeps the latest ones and
 * serves them to their owner, live or on demand.
 */
@Service
@RequiredArgsConstructor
public class RequestLogService {

  /** Requests kept per project; older ones are dropped as new ones arrive. */
  static final int KEEP = 500;

  /** Requests older than this are dropped too. */
  static final Duration RETENTION = Duration.ofDays(7);

  /** Bodies are cut to this many characters. */
  static final int MAX_BODY_CHARS = 64 * 1024;

  static final String MASK = "••••";

  private static final JsonMapper JSON = JsonMapper.builder().build();
  private static final TypeReference<List<List<String>>> PAIRS = new TypeReference<>() {};
  private static final Set<String> CREDENTIAL_HEADERS =
      Set.of("authorization", "proxy-authorization", "cookie", "set-cookie");
  private static final List<String> CREDENTIAL_HINTS =
      List.of("key", "token", "secret", "password", "session");

  private final RequestLogRepository logs;
  private final ProjectRepository projects;
  private final MockEndpointRepository endpoints;
  private final ProjectService projectService;
  private final InspectorStream stream;
  private final Clock clock;

  /** Stores the request, drops the ones beyond the limits and pushes it to open inspectors. */
  @Transactional
  public void record(MockRequestHandledEvent event) {
    Project project = projects.findById(event.projectId()).orElse(null);
    if (project == null) {
      return;
    }
    Set<String> secrets = new HashSet<>(CREDENTIAL_HEADERS);
    addApiKeyHeader(secrets, project.getAuth());

    MockEndpoint endpoint =
        event.endpointId() == null ? null : endpoints.findById(event.endpointId()).orElse(null);
    String responseName = null;
    if (endpoint != null) {
      addApiKeyHeader(secrets, endpoint.getAuth());
      responseName =
          endpoint.getResponses().stream()
              .filter(response -> response.getId().equals(event.responseId()))
              .map(EndpointResponse::getName)
              .findFirst()
              .orElse(null);
    }

    String requestBody = event.request().body();
    String responseBody =
        event.response().body().length == 0
            ? null
            : new String(event.response().body(), StandardCharsets.UTF_8);
    RequestLog log =
        logs.save(
            RequestLog.builder()
                .projectId(project.getId())
                .endpointId(event.endpointId())
                .responseId(event.responseId())
                .endpointName(endpoint == null ? null : endpoint.getName())
                .responseName(responseName)
                .method(event.method())
                .path(event.path())
                .query(write(queryPairs(event.request().query())))
                .requestHeaders(write(headerPairs(event.request().headers(), secrets)))
                .requestBody(cut(requestBody))
                .requestBodyTruncated(isCut(requestBody))
                .status(event.status())
                .responseHeaders(write(headerPairs(event.response().headers(), secrets)))
                .responseBody(cut(responseBody))
                .responseBodyTruncated(isCut(responseBody))
                .durationMs(event.durationMs())
                .handledAt(event.handledAt())
                .build());
    logs.prune(project.getId(), clock.instant().minus(RETENTION), KEEP);

    RequestLogSummaryResponse summary = summary(log);
    afterCommit(() -> stream.publish(project.getId(), summary));
  }

  /** The project's latest requests that match the filter, newest first. */
  @Transactional(readOnly = true)
  public List<RequestLogSummaryResponse> list(UUID projectId, RequestLogFilter filter, User owner) {
    projectService.getOwnedProject(projectId, owner);
    return logs
        .findAll(
            filter.forProject(projectId),
            PageRequest.of(0, KEEP, Sort.by(Sort.Direction.DESC, "handledAt")))
        .stream()
        .map(RequestLogService::summary)
        .toList();
  }

  @Transactional(readOnly = true)
  public RequestLogResponse get(UUID projectId, UUID logId, User owner) {
    projectService.getOwnedProject(projectId, owner);
    RequestLog log =
        logs.findByIdAndProjectId(logId, projectId)
            .orElseThrow(() -> ResourceNotFoundException.of("Request", logId));
    return new RequestLogResponse(
        log.getId(),
        log.getMethod(),
        log.getPath(),
        queryString(read(log.getQuery())),
        log.getStatus(),
        log.getDurationMs(),
        log.getHandledAt(),
        log.getEndpointId(),
        log.getEndpointName(),
        log.getResponseName(),
        read(log.getQuery()),
        read(log.getRequestHeaders()),
        log.getRequestBody(),
        log.isRequestBodyTruncated(),
        read(log.getResponseHeaders()),
        log.getResponseBody(),
        log.isResponseBodyTruncated());
  }

  @Transactional
  public void clear(UUID projectId, User owner) {
    projectService.getOwnedProject(projectId, owner);
    logs.deleteAllByProject(projectId);
  }

  /** Opens a live stream of the project's new requests. */
  @Transactional(readOnly = true)
  public SseEmitter subscribe(UUID projectId, User owner) {
    projectService.getOwnedProject(projectId, owner);
    return stream.subscribe(projectId);
  }

  private static RequestLogSummaryResponse summary(RequestLog log) {
    return new RequestLogSummaryResponse(
        log.getId(),
        log.getMethod(),
        log.getPath(),
        queryString(read(log.getQuery())),
        log.getStatus(),
        log.getDurationMs(),
        log.getHandledAt(),
        log.getEndpointId(),
        log.getEndpointName(),
        log.getResponseName());
  }

  private static void addApiKeyHeader(Set<String> secrets, AuthSettings auth) {
    if (auth != null && auth.getApiKeyHeader() != null) {
      secrets.add(auth.getApiKeyHeader().toLowerCase(Locale.ROOT));
    }
  }

  private static List<List<String>> headerPairs(HttpHeaders headers, Set<String> secrets) {
    List<List<String>> pairs = new ArrayList<>();
    headers.forEach((name, values) -> {
      for (String value : values) {
        pairs.add(List.of(name, isSecret(name, secrets) ? mask(value) : value));
      }
    });
    return pairs;
  }

  private static List<List<String>> queryPairs(Map<String, List<String>> query) {
    List<List<String>> pairs = new ArrayList<>();
    query.forEach((name, values) -> values.forEach(value -> pairs.add(List.of(name, value))));
    return pairs;
  }

  private static boolean isSecret(String name, Set<String> secrets) {
    String lower = name.toLowerCase(Locale.ROOT);
    return secrets.contains(lower) || CREDENTIAL_HINTS.stream().anyMatch(lower::contains);
  }

  /** Keeps the scheme ("Bearer") and the last 4 characters of long values, to tell them apart. */
  static String mask(String value) {
    String scheme = "";
    String secret = value;
    int space = value.indexOf(' ');
    if (space > 0) {
      scheme = value.substring(0, space + 1);
      secret = value.substring(space + 1);
    }
    return secret.length() < 12
        ? scheme + MASK
        : scheme + MASK + secret.substring(secret.length() - 4);
  }

  private static String queryString(List<NameValue> query) {
    return query.stream()
        .map(pair -> pair.value().isEmpty() ? pair.name() : pair.name() + "=" + pair.value())
        .collect(Collectors.joining("&"));
  }

  private static @Nullable String cut(@Nullable String body) {
    return isCut(body) ? body.substring(0, MAX_BODY_CHARS) : body;
  }

  private static boolean isCut(@Nullable String body) {
    return body != null && body.length() > MAX_BODY_CHARS;
  }

  private static String write(List<List<String>> pairs) {
    return JSON.writeValueAsString(pairs);
  }

  private static List<NameValue> read(String json) {
    return JSON.readValue(json, PAIRS).stream()
        .map(pair -> new NameValue(pair.get(0), pair.get(1)))
        .toList();
  }

  private static void afterCommit(Runnable action) {
    if (!TransactionSynchronizationManager.isSynchronizationActive()) {
      action.run();
      return;
    }
    TransactionSynchronizationManager.registerSynchronization(
        new TransactionSynchronization() {
          @Override
          public void afterCommit() {
            action.run();
          }
        });
  }
}
