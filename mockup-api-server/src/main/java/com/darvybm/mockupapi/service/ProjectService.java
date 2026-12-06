package com.darvybm.mockupapi.service;

import com.darvybm.mockupapi.dto.request.AuthSettingsRequest;
import com.darvybm.mockupapi.dto.request.ProjectRequest;
import com.darvybm.mockupapi.dto.request.ProjectSettingsRequest;
import com.darvybm.mockupapi.dto.response.PageResponse;
import com.darvybm.mockupapi.dto.response.ProjectResponse;
import com.darvybm.mockupapi.dto.response.ProjectSummaryResponse;
import com.darvybm.mockupapi.exception.ConflictException;
import com.darvybm.mockupapi.exception.ResourceNotFoundException;
import com.darvybm.mockupapi.mapper.ProjectMapper;
import com.darvybm.mockupapi.model.entity.Project;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.repository.ProjectRepository;
import com.darvybm.mockupapi.validation.EntityValidator;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Project management. Every operation is scoped to the owner: projects of other users behave as if
 * they did not exist (404), so their existence is never revealed.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProjectService {

  static final int MAX_PUBLIC_ID_ATTEMPTS = 5;

  private final ProjectRepository projectRepository;
  private final ProjectMapper projectMapper;
  private final EntityValidator entityValidator;

  public PageResponse<ProjectSummaryResponse> list(User owner, Pageable pageable) {
    return PageResponse.of(
        projectRepository.findAllByOwnerId(owner.getId(), pageable), projectMapper::toSummary);
  }

  public ProjectResponse get(UUID id, User owner) {
    return projectMapper.toResponse(getOwnedProject(id, owner));
  }

  @Transactional
  public ProjectResponse create(ProjectRequest request, User owner) {
    String name = request.name().strip();
    if (projectRepository.existsByOwnerIdAndNameIgnoreCase(owner.getId(), name)) {
      throw duplicateName(name);
    }
    Project project = new Project(owner, name, request.description());
    project.setColor(request.color());
    project.setIcon(request.icon());
    project.changePublicId(uniquePublicId());
    entityValidator.validate(project);
    return projectMapper.toResponse(projectRepository.saveAndFlush(project));
  }

  @Transactional
  public ProjectResponse update(UUID id, ProjectRequest request, User owner) {
    Project project = getOwnedProject(id, owner);
    String name = request.name().strip();
    if (projectRepository.existsByOwnerIdAndNameIgnoreCaseAndIdNot(owner.getId(), name, id)) {
      throw duplicateName(name);
    }
    project.setName(name);
    project.setDescription(request.description());
    project.setColor(request.color());
    project.setIcon(request.icon());
    return save(project);
  }

  @Transactional
  public ProjectResponse updateSettings(UUID id, ProjectSettingsRequest request, User owner) {
    Project project = getOwnedProject(id, owner);
    projectMapper.applySettings(request, project.getSettings());
    return save(project);
  }

  @Transactional
  public ProjectResponse updateAuth(UUID id, AuthSettingsRequest request, User owner) {
    Project project = getOwnedProject(id, owner);
    projectMapper.applyAuth(request, project.getAuth());
    return save(project);
  }

  /** Gives the project a new public URL; the previous one stops working immediately. */
  @Transactional
  public ProjectResponse regeneratePublicId(UUID id, User owner) {
    Project project = getOwnedProject(id, owner);
    // Find a free id before modifying the entity: the query would otherwise auto-flush it.
    project.changePublicId(uniquePublicId());
    return save(project);
  }

  @Transactional
  public void delete(UUID id, User owner) {
    projectRepository.delete(getOwnedProject(id, owner));
  }

  /** Loads a project owned by the given user, or fails with 404. Shared with other services. */
  public Project getOwnedProject(UUID id, User owner) {
    return projectRepository
        .findByIdAndOwnerId(id, owner.getId())
        .orElseThrow(() -> ResourceNotFoundException.of("Project", id));
  }

  private ProjectResponse save(Project project) {
    entityValidator.validate(project);
    return projectMapper.toResponse(projectRepository.saveAndFlush(project));
  }

  private String uniquePublicId() {
    for (int attempt = 0; attempt < MAX_PUBLIC_ID_ATTEMPTS; attempt++) {
      String candidate = Project.randomPublicId();
      if (!projectRepository.existsByPublicId(candidate)) {
        return candidate;
      }
    }
    throw new IllegalStateException("Could not generate a unique public id");
  }

  private static ConflictException duplicateName(String name) {
    return new ConflictException("A project named '" + name + "' already exists");
  }
}
