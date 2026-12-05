package com.darvybm.mockupapi.repositories;

import com.darvybm.mockupapi.enums.UserRole;
import com.darvybm.mockupapi.models.User;
import java.util.Collection;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, Integer> {
  User findById(UUID id);

  Collection<Object> findByRole(UserRole userRole);

  User findByUsername(String username);

  void deleteById(UUID id);
}
