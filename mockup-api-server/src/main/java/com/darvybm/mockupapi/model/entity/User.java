package com.darvybm.mockupapi.model.entity;

import com.darvybm.mockupapi.model.enums.UserRole;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.Locale;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** A person who can sign in and own projects. */
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(
    name = "users",
    uniqueConstraints = {
      @UniqueConstraint(name = "uk_users_username", columnNames = "username"),
      @UniqueConstraint(name = "uk_users_email", columnNames = "email")
    })
public class User extends BaseEntity {

  @NotBlank
  @Size(max = 100)
  @Column(nullable = false, length = 100)
  private String name;

  @NotBlank
  @Size(min = 3, max = 50)
  @Pattern(
      regexp = "^[a-z0-9._-]+$",
      message = "may only contain lowercase letters, digits, '.', '_' and '-'")
  @Column(nullable = false, length = 50)
  private String username;

  @NotBlank
  @Email
  @Size(max = 254)
  @Column(nullable = false, length = 254)
  private String email;

  @NotBlank
  @Size(max = 100)
  @Column(name = "password_hash", nullable = false, length = 100)
  private String passwordHash;

  @NotNull
  @Enumerated(EnumType.STRING)
  @Column(nullable = false, length = 20)
  private UserRole role;

  @Column(nullable = false)
  private boolean enabled = true;

  public User(String name, String username, String email, String passwordHash, UserRole role) {
    setName(name);
    setUsername(username);
    setEmail(email);
    this.passwordHash = passwordHash;
    this.role = role;
  }

  public void setName(String name) {
    this.name = name == null ? null : name.strip();
  }

  /** Usernames are case-insensitive and stored in lowercase. */
  public void setUsername(String username) {
    this.username = username == null ? null : username.strip().toLowerCase(Locale.ROOT);
  }

  /** Emails are case-insensitive and stored in lowercase. */
  public void setEmail(String email) {
    this.email = email == null ? null : email.strip().toLowerCase(Locale.ROOT);
  }

  public boolean isAdmin() {
    return role == UserRole.ADMIN;
  }
}
