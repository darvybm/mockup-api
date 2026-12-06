package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.dto.request.EndpointRequest;
import com.darvybm.mockupapi.dto.request.EndpointStatusRequest;
import com.darvybm.mockupapi.dto.response.EndpointDetailResponse;
import com.darvybm.mockupapi.dto.response.EndpointSummaryResponse;
import com.darvybm.mockupapi.dto.response.PageResponse;
import com.darvybm.mockupapi.security.CurrentUserProvider;
import com.darvybm.mockupapi.service.MockEndpointService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springdoc.core.annotations.ParameterObject;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@Tag(name = "Endpoints", description = "Hand-defined routes of a project and their responses")
@RestController
@RequestMapping("/api/projects/{projectId}/endpoints")
@RequiredArgsConstructor
public class EndpointApiController {

  private static final Set<String> SORTABLE =
      Set.of("pathTemplate", "method", "name", "createdAt", "updatedAt");

  private final MockEndpointService endpointService;
  private final CurrentUserProvider currentUser;

  @Operation(
      summary = "List the endpoints of a project",
      description = "Sortable by pathTemplate, method, name, createdAt, updatedAt.")
  @ProblemResponses({400, 404})
  @GetMapping
  public PageResponse<EndpointSummaryResponse> list(
      @PathVariable UUID projectId,
      @ParameterObject @PageableDefault(sort = "pathTemplate") Pageable pageable) {
    return endpointService.list(
        projectId, currentUser.getCurrentUser(), Pagination.restrictSort(pageable, SORTABLE));
  }

  @Operation(
      summary = "Create an endpoint",
      description = "An endpoint is saved together with all its responses and rules.")
  @ProblemResponses({400, 403, 404, 409, 422})
  @PostMapping
  public ResponseEntity<EndpointDetailResponse> create(
      @PathVariable UUID projectId, @Valid @RequestBody EndpointRequest request) {
    EndpointDetailResponse endpoint =
        endpointService.create(projectId, request, currentUser.getCurrentUser());
    return ResponseEntity.created(locationOf(projectId, endpoint.id())).body(endpoint);
  }

  @Operation(summary = "Get an endpoint with its responses and rules")
  @ProblemResponses({400, 404})
  @GetMapping("/{id}")
  public EndpointDetailResponse get(@PathVariable UUID projectId, @PathVariable UUID id) {
    return endpointService.get(projectId, id, currentUser.getCurrentUser());
  }

  @Operation(
      summary = "Replace an endpoint",
      description = "Its responses are replaced as a whole.")
  @ProblemResponses({400, 403, 404, 409})
  @PutMapping("/{id}")
  public EndpointDetailResponse update(
      @PathVariable UUID projectId,
      @PathVariable UUID id,
      @Valid @RequestBody EndpointRequest request) {
    return endpointService.update(projectId, id, request, currentUser.getCurrentUser());
  }

  @Operation(summary = "Enable or disable an endpoint")
  @ProblemResponses({400, 403, 404, 409})
  @PatchMapping("/{id}")
  public EndpointDetailResponse setEnabled(
      @PathVariable UUID projectId,
      @PathVariable UUID id,
      @Valid @RequestBody EndpointStatusRequest request) {
    return endpointService.setEnabled(
        projectId, id, request.enabled(), currentUser.getCurrentUser());
  }

  @Operation(
      summary = "Duplicate an endpoint",
      description = "The copy gets a free path such as /books/copy or /books/copy-2.")
  @ProblemResponses({400, 403, 404, 409, 422})
  @PostMapping("/{id}/duplicate")
  public ResponseEntity<EndpointDetailResponse> duplicate(
      @PathVariable UUID projectId, @PathVariable UUID id) {
    EndpointDetailResponse copy =
        endpointService.duplicate(projectId, id, currentUser.getCurrentUser());
    return ResponseEntity.created(locationOf(projectId, copy.id())).body(copy);
  }

  @Operation(summary = "Delete an endpoint")
  @ProblemResponses({400, 403, 404})
  @DeleteMapping("/{id}")
  public ResponseEntity<Void> delete(@PathVariable UUID projectId, @PathVariable UUID id) {
    endpointService.delete(projectId, id, currentUser.getCurrentUser());
    return ResponseEntity.noContent().build();
  }

  private static URI locationOf(UUID projectId, UUID endpointId) {
    return ServletUriComponentsBuilder.fromCurrentContextPath()
        .path("/api/projects/{projectId}/endpoints/{id}")
        .buildAndExpand(projectId, endpointId)
        .toUri();
  }
}
