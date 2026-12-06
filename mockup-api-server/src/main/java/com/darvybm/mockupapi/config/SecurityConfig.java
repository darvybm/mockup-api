package com.darvybm.mockupapi.config;

import com.darvybm.mockupapi.model.enums.UserRole;
import com.darvybm.mockupapi.security.ProblemDetailsSecurityHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.CsrfConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer.FrameOptionsConfig;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy;

/**
 * Four filter chains:
 *
 * <ul>
 *   <li>Mock APIs ({@code /m/**}): public and stateless; their own authentication is checked by the
 *       engine according to each project's settings.
 *   <li>REST API ({@code /api/**}): answers security failures with JSON problem details.
 *   <li>API documentation (Swagger UI and the OpenAPI spec): public, read-only.
 *   <li>Everything else: nothing is served there, so it is public, stateless and answers 404.
 * </ul>
 *
 * The server is a pure backend: the React app is deployed separately and reaches it under the same
 * domain. Users sign in through {@code POST /api/auth/login}, which stores the security context in
 * the HTTP session. The API and the documentation share that session and one CSRF token. The token
 * travels in the {@code XSRF-TOKEN} cookie, readable by the page's own JavaScript, and must come
 * back as the {@code X-XSRF-TOKEN} header or the {@code _csrf} form field on unsafe requests. Other
 * sites cannot read the cookie, so they cannot forge the header.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

  static final String CONTENT_SECURITY_POLICY =
      "default-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; "
          + "form-action 'self'; frame-ancestors 'none'";

  /** Swagger UI sets inline styles at runtime; scripts stay restricted to the application. */
  static final String DOCS_CONTENT_SECURITY_POLICY =
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
          + "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

  static final String[] DOCS_PATHS = {"/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**"};

  private static final String ADMIN = UserRole.ADMIN.name();

  /** Stores hashes with an algorithm prefix (e.g. {@code {bcrypt}}) so it can evolve later. */
  @Bean
  public PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();
  }

  /**
   * Authenticates sign-in requests against the user store. For unknown users it still hashes the
   * password, so response times do not reveal which accounts exist.
   */
  @Bean
  public AuthenticationManager authenticationManager(
      UserDetailsService userDetailsService, PasswordEncoder passwordEncoder) {
    DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
    provider.setPasswordEncoder(passwordEncoder);
    return new ProviderManager(provider);
  }

  /** Keeps the signed-in user in the HTTP session between requests. */
  @Bean
  public SecurityContextRepository securityContextRepository() {
    return new HttpSessionSecurityContextRepository();
  }

  /** One CSRF cookie shared by every stateful chain. */
  @Bean
  public CookieCsrfTokenRepository csrfTokenRepository() {
    CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
    repository.setCookieCustomizer(cookie -> cookie.sameSite("Lax"));
    return repository;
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
      HttpSecurity http,
      ProblemDetailsSecurityHandler problemHandler,
      CookieCsrfTokenRepository csrfTokenRepository,
      SecurityContextRepository securityContextRepository)
      throws Exception {
    return http.securityMatcher("/api/**")
        .authorizeHttpRequests(auth ->
            auth.requestMatchers("/api/auth/**")
                .permitAll()
                .requestMatchers("/api/admin/**")
                .hasRole(ADMIN)
                .anyRequest()
                .authenticated())
        .securityContext(context -> context.securityContextRepository(securityContextRepository))
        .csrf(csrf -> cookieCsrf(csrf, csrfTokenRepository))
        .exceptionHandling(exceptions ->
            exceptions.authenticationEntryPoint(problemHandler).accessDeniedHandler(problemHandler))
        .build();
  }

  @Bean
  @Order(2)
  public SecurityFilterChain docsSecurityFilterChain(
      HttpSecurity http, CookieCsrfTokenRepository csrfTokenRepository) throws Exception {
    return http.securityMatcher(DOCS_PATHS)
        .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
        .csrf(csrf -> cookieCsrf(csrf, csrfTokenRepository))
        .headers(headers -> securityHeaders(headers, DOCS_CONTENT_SECURITY_POLICY))
        .build();
  }

  @Bean
  @Order(3)
  public SecurityFilterChain fallbackSecurityFilterChain(HttpSecurity http) throws Exception {
    // Nothing is served outside the chains above, so there is no state or data to protect here.
    return http.authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
        .csrf(AbstractHttpConfigurer::disable)
        .sessionManagement(
            session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .requestCache(AbstractHttpConfigurer::disable)
        .logout(AbstractHttpConfigurer::disable)
        .headers(headers -> securityHeaders(headers, CONTENT_SECURITY_POLICY))
        .build();
  }

  /**
   * Cookie-based CSRF for JavaScript clients: {@code spa()} accepts the raw token in the header and
   * the BREACH-protected token in form fields, and writes the cookie on every response.
   */
  private static void cookieCsrf(
      CsrfConfigurer<HttpSecurity> csrf, CookieCsrfTokenRepository repository) {
    csrf.spa().csrfTokenRepository(repository);
  }

  private static void securityHeaders(
      HeadersConfigurer<HttpSecurity> headers, String contentSecurityPolicy) {
    headers
        .frameOptions(FrameOptionsConfig::deny)
        .referrerPolicy(referrer -> referrer.policy(ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
        .contentSecurityPolicy(csp -> csp.policyDirectives(contentSecurityPolicy));
  }
}
