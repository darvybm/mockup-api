package com.darvybm.mockupapi.mapper;

import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.request.ProjectSettingsRequest;
import com.darvybm.mockupapi.dto.response.AuthSettingsResponse;
import com.darvybm.mockupapi.dto.response.ProjectResponse;
import com.darvybm.mockupapi.dto.response.ProjectSettingsResponse;
import com.darvybm.mockupapi.dto.response.ProjectSummaryResponse;
import com.darvybm.mockupapi.model.entity.AuthSettings;
import com.darvybm.mockupapi.model.entity.Project;
import com.darvybm.mockupapi.model.entity.ProjectSettings;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class ProjectMapper {

  public ProjectSummaryResponse toSummary(Project project) {
    return new ProjectSummaryResponse(
        project.getId(),
        project.getName(),
        project.getDescription(),
        project.getColor(),
        project.getIcon(),
        project.getPublicId(),
        project.getEndpointCount(),
        project.getUpdatedAt());
  }

  public ProjectResponse toResponse(Project project) {
    return new ProjectResponse(
        project.getId(),
        project.getName(),
        project.getDescription(),
        project.getColor(),
        project.getIcon(),
        project.getPublicId(),
        toResponse(project.getSettings()),
        toResponse(project.getAuth()),
        project.getEndpointCount(),
        project.getCreatedAt(),
        project.getUpdatedAt());
  }

  public void applySettings(ProjectSettingsRequest request, ProjectSettings settings) {
    settings.setPaginationStyle(request.paginationStyle());
    settings.setResponseEnvelope(request.responseEnvelope());
    settings.setNamingConvention(request.namingConvention());
    settings.setErrorFormat(request.errorFormat());
    settings.setCorsEnabled(request.corsEnabled());
    settings.getAllowedOrigins().clear();
    if (request.allowedOrigins() != null) {
      request.allowedOrigins().stream()
          .map(String::strip)
          .distinct()
          .forEach(settings.getAllowedOrigins()::add);
    }
    settings.setDefaultDelayMs(request.defaultDelayMs());
  }

  /** Copies the request onto the settings; secret fields left {@code null} keep their value. */
  public void applyAuth(AuthSettingsRequest request, AuthSettings auth) {
    auth.setType(request.type());
    auth.setApiKeyHeader(blankToNull(request.apiKeyHeader()));
    auth.setBasicUsername(blankToNull(request.basicUsername()));
    if (request.apiKeyValue() != null) {
      auth.setApiKeyValue(blankToNull(request.apiKeyValue()));
    }
    if (request.jwtSecret() != null) {
      auth.setJwtSecret(blankToNull(request.jwtSecret()));
    }
    if (request.basicPassword() != null) {
      auth.setBasicPassword(blankToNull(request.basicPassword()));
    }
  }

  private ProjectSettingsResponse toResponse(ProjectSettings settings) {
    return new ProjectSettingsResponse(
        settings.getPaginationStyle(),
        settings.getResponseEnvelope(),
        settings.getNamingConvention(),
        settings.getErrorFormat(),
        settings.isCorsEnabled(),
        List.copyOf(settings.getAllowedOrigins()),
        settings.getDefaultDelayMs());
  }

  private AuthSettingsResponse toResponse(AuthSettings auth) {
    return new AuthSettingsResponse(
        auth.getType(),
        auth.getApiKeyHeader(),
        auth.getApiKeyValue() != null,
        auth.getJwtSecret() != null,
        auth.getBasicUsername(),
        auth.getBasicPassword() != null);
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.strip();
  }
}
