package com.darvybm.mockupapi.model.entity;

import com.darvybm.mockupapi.model.enums.ErrorFormat;
import com.darvybm.mockupapi.model.enums.NamingConvention;
import com.darvybm.mockupapi.model.enums.PaginationStyle;
import com.darvybm.mockupapi.model.enums.ResponseEnvelope;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/** API contract a project's mocks follow, so they behave like the real backend will. */
@Getter
@Setter
@Embeddable
public class ProjectSettings {

  public static final int MAX_DELAY_MS = 10_000;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private PaginationStyle paginationStyle = PaginationStyle.PAGE;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private ResponseEnvelope responseEnvelope = ResponseEnvelope.NONE;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private NamingConvention namingConvention = NamingConvention.CAMEL_CASE;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private ErrorFormat errorFormat = ErrorFormat.PROBLEM_DETAILS;

  @Column(nullable = false)
  private boolean corsEnabled = true;

  @Size(max = 20)
  @ElementCollection
  @CollectionTable(name = "project_allowed_origins", joinColumns = @JoinColumn(name = "project_id"))
  @Column(name = "origin", nullable = false, length = 255)
  private List<
          @Pattern(
              regexp = "^(\\*|https?://[A-Za-z0-9.-]+(:\\d{1,5})?)$",
              message = "must be '*' or an origin such as https://app.example.com")
          String>
      allowedOrigins = new ArrayList<>();

  @Min(0)
  @Max(MAX_DELAY_MS)
  @Column(nullable = false)
  private int defaultDelayMs;
}
