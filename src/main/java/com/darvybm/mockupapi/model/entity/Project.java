package com.darvybm.mockupapi.model.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.Formula;

/** A mock API owned by a user, reachable at {@code /m/{publicId}/...}. */
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(
    name = "projects",
    uniqueConstraints = {
      @UniqueConstraint(name = "uk_projects_public_id", columnNames = "public_id"),
      @UniqueConstraint(
          name = "uk_projects_owner_name",
          columnNames = {"owner_id", "name"})
    },
    indexes = @Index(name = "idx_projects_owner", columnList = "owner_id"))
public class Project extends BaseEntity {

  public static final int PUBLIC_ID_LENGTH = 8;
  public static final int MAX_ENDPOINTS = 200;

  private static final String PUBLIC_ID_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
  private static final SecureRandom RANDOM = new SecureRandom();

  @NotNull
  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "owner_id", nullable = false)
  private User owner;

  @NotBlank
  @Size(max = 100)
  @Column(nullable = false, length = 100)
  private String name;

  @NotBlank
  @Pattern(regexp = "^[a-z0-9]{" + PUBLIC_ID_LENGTH + "}$")
  @Setter(AccessLevel.NONE)
  @Column(name = "public_id", nullable = false, length = PUBLIC_ID_LENGTH)
  private String publicId;

  @Size(max = 1000)
  @Column(length = 1000)
  private String description;

  @Valid @NotNull @Embedded private ProjectSettings settings = new ProjectSettings();

  @Valid @NotNull @Embedded private AuthSettings auth = new AuthSettings();

  @Getter(AccessLevel.NONE)
  @Setter(AccessLevel.NONE)
  @OneToMany(mappedBy = "project", cascade = CascadeType.ALL, orphanRemoval = true)
  @OrderBy("pathTemplate ASC, method ASC")
  private List<MockEndpoint> endpoints = new ArrayList<>();

  /** Number of endpoints, computed in the same query to avoid loading the collection. */
  @Setter(AccessLevel.NONE)
  @Formula("(select count(*) from mock_endpoints e where e.project_id = id)")
  private int endpointCount;

  public Project(User owner, String name, String description) {
    this.owner = owner;
    setName(name);
    this.description = description;
    regeneratePublicId();
  }

  public void setName(String name) {
    this.name = name == null ? null : name.strip();
  }

  /** Returns a random candidate public id; uniqueness is checked by the caller. */
  public static String randomPublicId() {
    StringBuilder id = new StringBuilder(PUBLIC_ID_LENGTH);
    for (int i = 0; i < PUBLIC_ID_LENGTH; i++) {
      id.append(PUBLIC_ID_ALPHABET.charAt(RANDOM.nextInt(PUBLIC_ID_ALPHABET.length())));
    }
    return id.toString();
  }

  /** Changes the public id; the previous public URL stops working. */
  public void changePublicId(String publicId) {
    this.publicId = publicId;
  }

  /** Assigns a new random public id; the previous public URL stops working. */
  public void regeneratePublicId() {
    changePublicId(randomPublicId());
  }

  public List<MockEndpoint> getEndpoints() {
    return Collections.unmodifiableList(endpoints);
  }

  public void addEndpoint(MockEndpoint endpoint) {
    endpoints.add(endpoint);
    endpoint.setProject(this);
  }

  public void removeEndpoint(MockEndpoint endpoint) {
    endpoints.remove(endpoint);
    endpoint.setProject(null);
  }
}
