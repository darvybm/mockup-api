package com.darvybm.mockupapi.repository;

import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MockEndpointRepository extends JpaRepository<MockEndpoint, UUID> {

  Page<MockEndpoint> findAllByProjectId(UUID projectId, Pageable pageable);

  Optional<MockEndpoint> findByIdAndProjectOwnerId(UUID id, UUID ownerId);

  boolean existsByProjectIdAndMethodAndPathTemplate(
      UUID projectId, HttpMethod method, String pathTemplate);
}
