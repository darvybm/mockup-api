package com.darvybm.mockupapi.repositories;

import com.darvybm.mockupapi.models.Mock;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface MockRepository extends JpaRepository<Mock, Integer> {
  Mock findById(UUID id);

  Mock findByHash(String hash);

  List<Mock> findAllByUserId(UUID id);

  List<Mock> findAllByProjectId(UUID id);

  void deleteById(UUID id);
}
