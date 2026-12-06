package com.darvybm.mockupapi.engine;

import static com.darvybm.mockupapi.engine.EngineTestData.headers;
import static com.darvybm.mockupapi.engine.EngineTestData.request;
import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.model.entity.AuthSettings;
import com.darvybm.mockupapi.model.enums.AuthType;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;

class AuthVerifierTest {

  private static final String SECRET = "a-very-long-test-secret-of-32-bytes!";

  private final AuthVerifier verifier = new AuthVerifier();

  private static IncomingRequest withHeaders(HttpHeaders headers) {
    return request("GET", "/x", headers, Map.of(), null);
  }

  private static String token(String secret, Instant expiresAt) {
    return Jwts.builder()
        .subject("ana")
        .expiration(Date.from(expiresAt))
        .signWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8)))
        .compact();
  }

  @Test
  void noneAcceptsEverything() {
    assertThat(verifier.verify(new AuthSettings(), withHeaders(new HttpHeaders()))).isEmpty();
  }

  @Nested
  class ApiKey {

    private final AuthSettings auth = new AuthSettings();

    ApiKey() {
      auth.setType(AuthType.API_KEY);
      auth.setApiKeyHeader("X-Api-Key");
      auth.setApiKeyValue("demo-key");
    }

    @Test
    void acceptsMatchingKey() {
      assertThat(verifier.verify(auth, withHeaders(headers("x-api-key", "demo-key")))).isEmpty();
    }

    @Test
    void rejectsMissingOrWrongKey() {
      assertThat(verifier.verify(auth, withHeaders(new HttpHeaders()))).isPresent();
      assertThat(verifier.verify(auth, withHeaders(headers("X-Api-Key", "wrong")))).isPresent();
    }
  }

  @Nested
  class Bearer {

    private final AuthSettings auth = new AuthSettings();

    Bearer() {
      auth.setType(AuthType.BEARER);
      auth.setJwtSecret(SECRET);
    }

    private HttpHeaders bearer(String token) {
      return headers(HttpHeaders.AUTHORIZATION, "Bearer " + token);
    }

    @Test
    void acceptsValidToken() {
      String token = token(SECRET, Instant.now().plusSeconds(60));

      assertThat(verifier.verify(auth, withHeaders(bearer(token)))).isEmpty();
    }

    @Test
    void rejectsExpiredToken() {
      String token = token(SECRET, Instant.now().minusSeconds(60));

      assertThat(verifier.verify(auth, withHeaders(bearer(token)))).isPresent();
    }

    @Test
    void rejectsTokenSignedWithAnotherSecret() {
      String token = token("another-secret-that-is-32-bytes-long", Instant.now().plusSeconds(60));

      assertThat(verifier.verify(auth, withHeaders(bearer(token)))).isPresent();
    }

    @Test
    void rejectsMalformedOrMissingToken() {
      assertThat(verifier.verify(auth, withHeaders(bearer("not.a.jwt")))).isPresent();
      assertThat(verifier.verify(auth, withHeaders(new HttpHeaders())))
          .hasValueSatisfying(rejection -> assertThat(rejection.challenge()).isEqualTo("Bearer"));
    }
  }

  @Nested
  class Basic {

    private final AuthSettings auth = new AuthSettings();

    Basic() {
      auth.setType(AuthType.BASIC);
      auth.setBasicUsername("demo");
      auth.setBasicPassword("s3cret:with-colon");
    }

    private HttpHeaders basic(String credentials) {
      String encoded =
          Base64.getEncoder().encodeToString(credentials.getBytes(StandardCharsets.UTF_8));
      return headers(HttpHeaders.AUTHORIZATION, "Basic " + encoded);
    }

    @Test
    void acceptsValidCredentialsIncludingColonInPassword() {
      assertThat(verifier.verify(auth, withHeaders(basic("demo:s3cret:with-colon")))).isEmpty();
    }

    @Test
    void rejectsWrongOrMalformedCredentials() {
      assertThat(verifier.verify(auth, withHeaders(basic("demo:wrong")))).isPresent();
      assertThat(verifier.verify(auth, withHeaders(basic("no-separator")))).isPresent();
      assertThat(
              verifier.verify(
                  auth, withHeaders(headers(HttpHeaders.AUTHORIZATION, "Basic %%%not-base64"))))
          .isPresent();
    }
  }
}
