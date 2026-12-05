package com.darvybm.mockupapi.model.entity;

import com.darvybm.mockupapi.model.enums.MatchMode;
import com.darvybm.mockupapi.validation.ValidEndpointResponse;
import com.darvybm.mockupapi.validation.ValidHttpStatus;
import jakarta.persistence.CascadeType;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.MapKeyColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * One possible answer of an endpoint: either its default response or a conditional one selected
 * when its rules match the incoming request.
 */
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(
    name = "endpoint_responses",
    indexes = @Index(name = "idx_responses_endpoint", columnList = "endpoint_id"))
@ValidEndpointResponse
public class EndpointResponse extends BaseEntity {

  public static final int MAX_BODY_LENGTH = 60_000;
  public static final int MAX_DELAY_MS = 10_000;
  public static final int MAX_HEADERS = 50;
  public static final int MAX_RULES = 20;

  @NotNull
  @Setter(AccessLevel.PACKAGE)
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "endpoint_id", nullable = false)
  private MockEndpoint endpoint;

  @NotBlank
  @Size(max = 100)
  @Column(nullable = false, length = 100)
  private String name;

  @Column(name = "is_default", nullable = false)
  private boolean defaultResponse;

  /** Lower values are evaluated first among conditional responses. */
  @Min(0)
  @Max(1000)
  @Column(nullable = false)
  private int priority;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 10)
  private MatchMode matchMode = MatchMode.ALL;

  @ValidHttpStatus
  @Column(nullable = false)
  private int statusCode = 200;

  @NotBlank
  @Size(max = 100)
  @Pattern(
      regexp = "^[a-z]+/[a-z0-9.+-]+(;.*)?$",
      flags = Pattern.Flag.CASE_INSENSITIVE,
      message = "must be a valid media type such as application/json")
  @Column(nullable = false, length = 100)
  private String contentType = "application/json";

  @Size(max = MAX_HEADERS)
  @ElementCollection
  @CollectionTable(
      name = "endpoint_response_headers",
      joinColumns = @JoinColumn(name = "response_id"))
  @MapKeyColumn(name = "header_name", length = 100)
  @Column(name = "header_value", nullable = false, length = 2000)
  private Map<
          @NotBlank @Size(max = 100)
          @Pattern(regexp = "^[A-Za-z0-9-]+$", message = "must be a valid HTTP header name") String,
          @NotNull @Size(max = 2000) String>
      headers = new LinkedHashMap<>();

  @Lob
  @Size(max = MAX_BODY_LENGTH)
  private String body;

  /** Whether {@link #body} and header values contain {@code {{...}}} template expressions. */
  @Column(nullable = false)
  private boolean templated;

  @Min(0)
  @Max(MAX_DELAY_MS)
  @Column(nullable = false)
  private int delayMinMs;

  @Min(0)
  @Max(MAX_DELAY_MS)
  @Column(nullable = false)
  private int delayMaxMs;

  /** Percentage (0-100) of calls that fail with {@link #failureStatusCode}. */
  @Min(0)
  @Max(100)
  @Column(nullable = false)
  private int failureRate;

  @ValidHttpStatus
  @Column(nullable = false)
  private int failureStatusCode = 503;

  @Valid
  @Size(max = MAX_RULES)
  @Getter(AccessLevel.NONE)
  @Setter(AccessLevel.NONE)
  @OneToMany(mappedBy = "response", cascade = CascadeType.ALL, orphanRemoval = true)
  private List<ResponseRule> rules = new ArrayList<>();

  public EndpointResponse(String name, boolean defaultResponse, int statusCode) {
    this.name = name;
    this.defaultResponse = defaultResponse;
    this.statusCode = statusCode;
  }

  public List<ResponseRule> getRules() {
    return Collections.unmodifiableList(rules);
  }

  public void addRule(ResponseRule rule) {
    rules.add(rule);
    rule.setResponse(this);
  }

  public void removeRule(ResponseRule rule) {
    rules.remove(rule);
    rule.setResponse(null);
  }
}
