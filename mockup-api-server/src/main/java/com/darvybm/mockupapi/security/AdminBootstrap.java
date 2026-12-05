package com.darvybm.mockupapi.security;

import com.darvybm.mockupapi.config.AdminProperties;
import com.darvybm.mockupapi.model.entity.User;
import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.repository.UserRepository;
import java.security.SecureRandom;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Creates the initial administrator on startup if none exists, so the application never ships with
 * hard-coded credentials.
 */
@Slf4j
@Component
@Order(1)
@RequiredArgsConstructor
public class AdminBootstrap implements ApplicationRunner {

  private static final String PASSWORD_ALPHABET =
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  private static final int PASSWORD_GROUPS = 4;
  private static final int PASSWORD_GROUP_LENGTH = 4;

  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final AdminProperties properties;
  private final SecureRandom random = new SecureRandom();

  @Override
  @Transactional
  public void run(ApplicationArguments args) {
    if (!properties.bootstrapEnabled() || userRepository.existsByRole(UserRole.ADMIN)) {
      return;
    }

    boolean generated = properties.password() == null || properties.password().isBlank();
    String password = generated ? generatePassword() : properties.password();
    User admin =
        new User(
            "Administrator",
            properties.username(),
            properties.email(),
            passwordEncoder.encode(password),
            UserRole.ADMIN);
    userRepository.save(admin);

    if (generated) {
      log.warn(
          "No administrator found. Created '{}' with a generated password: {}",
          admin.getUsername(),
          password);
      log.warn(
          "Set MOCKUPAPI_ADMIN_USERNAME and MOCKUPAPI_ADMIN_PASSWORD to choose the credentials.");
    } else {
      log.info("No administrator found. Created '{}' from configuration.", admin.getUsername());
    }
  }

  /** Generates a password such as {@code 7fQ2-xK9p-Lm4v-Zr8e}, always with a letter and a digit. */
  String generatePassword() {
    String password;
    do {
      StringBuilder builder = new StringBuilder();
      for (int group = 0; group < PASSWORD_GROUPS; group++) {
        if (group > 0) {
          builder.append('-');
        }
        for (int i = 0; i < PASSWORD_GROUP_LENGTH; i++) {
          builder.append(PASSWORD_ALPHABET.charAt(random.nextInt(PASSWORD_ALPHABET.length())));
        }
      }
      password = builder.toString();
    } while (!password.matches(".*[A-Za-z].*") || !password.matches(".*\\d.*"));
    return password;
  }
}
