package com.darvybm.mockupapi.repositories;

import com.darvybm.mockupapi.models.Project;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProjectRepository extends JpaRepository<Project, Integer> {
  Project findById(UUID id);

  List<Project> findAllByUserId(UUID user_id);

  void deleteById(UUID id);
}
