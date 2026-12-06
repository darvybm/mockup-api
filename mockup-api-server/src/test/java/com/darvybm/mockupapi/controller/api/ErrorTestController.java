package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.exception.BusinessRuleException;
import com.darvybm.mockupapi.exception.ConflictException;
import com.darvybm.mockupapi.exception.ResourceNotFoundException;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Test-only controller that raises each kind of error handled by the API exception handler. */
@RestController
@RequestMapping("/api/test")
class ErrorTestController {

  static final UUID PROJECT_ID = UUID.fromString("3f2a1c9e-0000-4000-8000-000000000001");

  record SampleRequest(@NotBlank String name, @Max(10) int count) {}

  @PostMapping("/validate")
  void validate(@Valid @RequestBody SampleRequest request) {}

  @GetMapping("/items/{id}")
  void item(@PathVariable UUID id) {}

  @GetMapping("/search")
  void search(@RequestParam String q) {}

  @GetMapping("/not-found")
  void notFound() {
    throw ResourceNotFoundException.of("Project", PROJECT_ID);
  }

  @GetMapping("/conflict")
  void conflict() {
    throw new ConflictException("A project named 'Bookstore' already exists");
  }

  @GetMapping("/business-rule")
  void businessRule() {
    throw new BusinessRuleException("The last administrator cannot be deleted");
  }

  @GetMapping("/locking")
  void locking() {
    throw new OptimisticLockingFailureException("Row was updated by another transaction");
  }

  @GetMapping("/integrity")
  void integrity() {
    throw new DataIntegrityViolationException("Unique index UK_SECRET_DETAIL violated");
  }

  @GetMapping("/denied")
  void denied() {
    throw new AccessDeniedException("internal policy name");
  }

  @GetMapping("/unexpected")
  void unexpected() {
    throw new IllegalStateException("connection string with password=hunter2");
  }
}
