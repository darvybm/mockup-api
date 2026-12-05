package com.darvybm.mockupapi.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.darvybm.mockupapi.config.AdminProperties;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AdminBootstrapTest {

  @Mock private UserRepository userRepository;

  private final PasswordEncoder passwordEncoder =
      PasswordEncoderFactories.createDelegatingPasswordEncoder();

  private AdminBootstrap bootstrap(AdminProperties properties) {
    return new AdminBootstrap(userRepository, passwordEncoder, properties);
  }

  private User savedUser() {
    ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
    verify(userRepository).save(captor.capture());
    return captor.getValue();
  }

  @Test
  void doesNothingWhenAnAdministratorExists() {
    when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(true);

    bootstrap(new AdminProperties(true, "admin", "admin@example.com", null)).run(null);

    verify(userRepository, never()).save(any());
  }

  @Test
  void doesNothingWhenDisabled() {
    bootstrap(new AdminProperties(false, "admin", "admin@example.com", null)).run(null);

    verify(userRepository, never()).save(any());
  }

  @Test
  void createsAdministratorFromConfiguration() {
    when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(false);

    bootstrap(new AdminProperties(true, "Owner", "owner@example.com", "Configured1")).run(null);

    User admin = savedUser();
    assertThat(admin.getUsername()).isEqualTo("owner");
    assertThat(admin.getEmail()).isEqualTo("owner@example.com");
    assertThat(admin.getRole()).isEqualTo(UserRole.ADMIN);
    assertThat(admin.getPasswordHash()).startsWith("{bcrypt}");
    assertThat(passwordEncoder.matches("Configured1", admin.getPasswordHash())).isTrue();
  }

  @Test
  void generatesStrongPasswordWhenNoneIsConfigured() {
    when(userRepository.existsByRole(UserRole.ADMIN)).thenReturn(false);

    bootstrap(new AdminProperties(true, "admin", "admin@example.com", " ")).run(null);

    assertThat(savedUser().getPasswordHash()).startsWith("{bcrypt}");
  }

  @Test
  void generatedPasswordsFollowTheFormatAndPolicy() {
    AdminBootstrap bootstrap = bootstrap(new AdminProperties(true, "a", "a@example.com", null));

    for (int i = 0; i < 100; i++) {
      assertThat(bootstrap.generatePassword())
          .matches("^[A-Za-z0-9]{4}(-[A-Za-z0-9]{4}){3}$")
          .containsPattern("[A-Za-z]")
          .containsPattern("\\d");
    }
  }
}
