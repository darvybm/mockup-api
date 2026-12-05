package com.darvybm.mockupapi.config;

import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.security.ProblemDetailsSecurityHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer.FrameOptionsConfig;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

/**
 * Three filter chains:
 *
 * <ul>
 *   <li>Mock APIs ({@code /m/**}): public and stateless; their own authentication is checked by the
 *       engine according to each project's settings.
 *   <li>REST API ({@code /api/**}): answers security failures with JSON problem details.
 *   <li>Server-rendered UI: form login.
 * </ul>
 *
 * The API and the UI share the session and require a CSRF token on unsafe requests (as a form field
 * or the {@code X-CSRF-TOKEN} header).
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

  static final String CONTENT_SECURITY_POLICY =
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; "
          + "form-action 'self'; frame-ancestors 'none'";

  private static final String ADMIN = UserRole.ADMIN.name();

  /** Stores hashes with an algorithm prefix (e.g. {@code {bcrypt}}) so it can evolve later. */
  @Bean
  public PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
  }

  @Bean
  @Order(0)
  public SecurityFilterChain mockApiSecurityFilterChain(HttpSecurity http) throws Exception {
    return http.securityMatcher("/m/**")
        .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
        .csrf(AbstractHttpConfigurer::disable)
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(AbstractHttpConfigurer::disable)
        .securityContext(AbstractHttpConfigurer::disable)
        .anonymous(AbstractHttpConfigurer::disable)
        .build();
  }

  @Bean
  @Order(1)
  public SecurityFilterChain apiSecurityFilterChain(
      HttpSecurity http, ProblemDetailsSecurityHandler problemHandler) throws Exception {
    return http.securityMatcher("/api/**")
        .authorizeHttpRequests(auth ->
            auth.requestMatchers("/api/admin/**").hasRole(ADMIN).anyRequest().authenticated())
        .exceptionHandling(exceptions ->
            exceptions.authenticationEntryPoint(problemHandler).accessDeniedHandler(problemHandler))
        .build();
  }

  @Bean
  @Order(2)
  public SecurityFilterChain webSecurityFilterChain(HttpSecurity http) throws Exception {
    return http.authorizeHttpRequests(auth ->
            auth.requestMatchers(
                    "/login", "/error/**", "/css/**", "/js/**", "/assets/**", "/favicon.ico")
                .permitAll()
                .requestMatchers("/admin/**")
                .hasRole(ADMIN)
                .anyRequest()
                .authenticated())
        .formLogin(
            login -> login.loginPage("/login").defaultSuccessUrl("/projects", true).permitAll())
        .logout(logout -> logout.logoutSuccessUrl("/login?logout").permitAll())
        .headers(headers ->
            headers
                .frameOptions(FrameOptionsConfig::deny)
                .referrerPolicy(
                    referrer -> referrer.policy(ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                .contentSecurityPolicy(csp -> csp.policyDirectives(CONTENT_SECURITY_POLICY)))
        .build();
  }
}
