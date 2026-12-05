package com.darvybm.mockupapi.repository;

import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MockEndpointRepository extends JpaRepository<MockEndpoint, UUID> {

  Page<MockEndpoint> findAllByProjectId(UUID projectId, Pageable pageable);

  Optional<MockEndpoint> findByIdAndProjectId(UUID id, UUID projectId);

  List<MockEndpoint> findAllByProjectIdAndEnabledTrue(UUID projectId);

  long countByProjectId(UUID projectId);

  boolean existsByProjectIdAndMethodAndRouteKey(UUID projectId, HttpMethod method, String routeKey);

  boolean existsByProjectIdAndMethodAndRouteKeyAndIdNot(
      UUID projectId, HttpMethod method, String routeKey, UUID id);
}
