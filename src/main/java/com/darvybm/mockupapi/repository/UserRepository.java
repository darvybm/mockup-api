package com.darvybm.mockupapi.repository;

import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, UUID> {

  Optional<User> findByUsername(String username);

  boolean existsByUsername(String username);

  boolean existsByEmail(String email);

  boolean existsByEmailAndIdNot(String email, UUID id);

  boolean existsByRole(UserRole role);

  long countByRoleAndEnabledTrue(UserRole role);

  /** Case-insensitive search on name, username and email. */
  @Query(
      """
      select u from User u
      where lower(u.name) like lower(concat('%', :query, '%'))
         or u.username like lower(concat('%', :query, '%'))
         or u.email like lower(concat('%', :query, '%'))
      """)
  Page<User> search(@Param("query") String query, Pageable pageable);
}
