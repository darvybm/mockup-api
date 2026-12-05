package com.darvybm.mockupapi.repository;

import com.darvybm.mockupapi.model.entity.Project;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectRepository extends JpaRepository<Project, UUID> {

  Page<Project> findAllByOwnerId(UUID ownerId, Pageable pageable);

  Optional<Project> findByIdAndOwnerId(UUID id, UUID ownerId);

  Optional<Project> findByPublicId(String publicId);

  boolean existsByPublicId(String publicId);

  boolean existsByOwnerIdAndNameIgnoreCase(UUID ownerId, String name);
}
