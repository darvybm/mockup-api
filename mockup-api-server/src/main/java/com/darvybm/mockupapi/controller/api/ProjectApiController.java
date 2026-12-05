package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.request.ProjectRequest;
import com.darvybm.mockupapi.dto.request.ProjectSettingsRequest;
import com.darvybm.mockupapi.dto.response.PageResponse;
import com.darvybm.mockupapi.dto.response.ProjectResponse;
import com.darvybm.mockupapi.dto.response.ProjectSummaryResponse;
import com.darvybm.mockupapi.security.CurrentUserProvider;
import com.darvybm.mockupapi.service.ProjectService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@Tag(name = "Projects", description = "Mock APIs owned by the signed-in user")
@RestController
@RequestMapping("/api/projects")
@RequiredArgsConstructor
public class ProjectApiController {

  private static final Set<String> SORTABLE = Set.of("name", "createdAt", "updatedAt");

  private final ProjectService projectService;
  private final CurrentUserProvider currentUser;

  @Operation(
      summary = "List your projects",
      description = "Sortable by name, createdAt, updatedAt.")
  @ProblemResponses(400)
  @GetMapping
  public PageResponse<ProjectSummaryResponse> list(
      @ParameterObject @PageableDefault(sort = "updatedAt", direction = Sort.Direction.DESC)
          Pageable pageable) {
    return projectService.list(
        currentUser.getCurrentUser(), Pagination.restrictSort(pageable, SORTABLE));
  }

  @Operation(summary = "Create a project")
  @ProblemResponses({400, 403, 409})
  @PostMapping
  public ResponseEntity<ProjectResponse> create(@Valid @RequestBody ProjectRequest request) {
    ProjectResponse project = projectService.create(request, currentUser.getCurrentUser());
    URI location =
        ServletUriComponentsBuilder.fromCurrentRequest()
            .path("/{id}")
            .buildAndExpand(project.id())
            .toUri();
    return ResponseEntity.created(location).body(project);
  }

  @Operation(summary = "Get a project")
  @ProblemResponses({400, 404})
  @GetMapping("/{id}")
  public ProjectResponse get(@PathVariable UUID id) {
    return projectService.get(id, currentUser.getCurrentUser());
  }

  @Operation(summary = "Rename or describe a project")
  @ProblemResponses({400, 403, 404, 409})
  @PutMapping("/{id}")
  public ProjectResponse update(@PathVariable UUID id, @Valid @RequestBody ProjectRequest request) {
    return projectService.update(id, request, currentUser.getCurrentUser());
  }

  @Operation(
      summary = "Update the API contract",
      description = "Pagination style, response envelope, naming, error format, CORS and delay.")
  @ProblemResponses({400, 403, 404, 409})
  @PutMapping("/{id}/settings")
  public ProjectResponse updateSettings(
      @PathVariable UUID id, @Valid @RequestBody ProjectSettingsRequest request) {
    return projectService.updateSettings(id, request, currentUser.getCurrentUser());
  }

  @Operation(
      summary = "Update authentication",
      description = "Secrets are write-only: omit one to keep its current value.")
  @ProblemResponses({400, 403, 404, 409})
  @PutMapping("/{id}/auth")
  public ProjectResponse updateAuth(
      @PathVariable UUID id, @Valid @RequestBody AuthSettingsRequest request) {
    return projectService.updateAuth(id, request, currentUser.getCurrentUser());
  }

  @Operation(
      summary = "Regenerate the public URL",
      description = "The previous /m/{publicId} URL stops working immediately.")
  @ProblemResponses({400, 403, 404, 409})
  @PostMapping("/{id}/public-id")
  public ProjectResponse regeneratePublicId(@PathVariable UUID id) {
    return projectService.regeneratePublicId(id, currentUser.getCurrentUser());
  }

  @Operation(summary = "Delete a project and all its endpoints")
  @ProblemResponses({400, 403, 404})
  @DeleteMapping("/{id}")
  public ResponseEntity<Void> delete(@PathVariable UUID id) {
    projectService.delete(id, currentUser.getCurrentUser());
    return ResponseEntity.noContent().build();
  }
}
