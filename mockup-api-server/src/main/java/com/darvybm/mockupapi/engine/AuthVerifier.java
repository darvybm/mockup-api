package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.entity.AuthSettings;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Optional;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;

/**
 * Checks a request against a project's authentication settings. Secrets are compared in constant
 * time so response timing does not reveal how much of a guess was correct.
 */
@Component
public class AuthVerifier {

  /** A rejected request: the message for the client and an optional WWW-Authenticate challenge. */
  public record Rejection(String message, String challenge) {}

  public Optional<Rejection> verify(AuthSettings auth, IncomingRequest request) {
    return switch (auth.getType()) {
      case NONE -> Optional.empty();
      case API_KEY -> verifyApiKey(auth, request);
      case BEARER -> verifyBearer(auth, request);
      case BASIC -> verifyBasic(auth, request);
    };
  }

  private static Optional<Rejection> verifyApiKey(AuthSettings auth, IncomingRequest request) {
    String provided = request.headers().getFirst(auth.getApiKeyHeader());
    return constantTimeEquals(provided, auth.getApiKeyValue())
        ? Optional.empty()
        : Optional.of(new Rejection("Missing or invalid API key", null));
  }

  private static Optional<Rejection> verifyBearer(AuthSettings auth, IncomingRequest request) {
    Rejection rejection = new Rejection("Missing or invalid bearer token", "Bearer");
    String token = credentials(request, "Bearer ");
    if (token == null) {
      return Optional.of(rejection);
    }
    try {
      Jwts.parser()
          .verifyWith(Keys.hmacShaKeyFor(auth.getJwtSecret().getBytes(StandardCharsets.UTF_8)))
          .build()
          .parseSignedClaims(token);
      return Optional.empty();
    } catch (JwtException | IllegalArgumentException e) {
      return Optional.of(rejection);
    }
  }

  private static Optional<Rejection> verifyBasic(AuthSettings auth, IncomingRequest request) {
    Rejection rejection =
        new Rejection("Missing or invalid credentials", "Basic realm=\"mockupapi\"");
    String encoded = credentials(request, "Basic ");
    if (encoded == null) {
      return Optional.of(rejection);
    }
    String decoded;
    try {
      decoded = new String(Base64.getDecoder().decode(encoded), StandardCharsets.UTF_8);
    } catch (IllegalArgumentException e) {
      return Optional.of(rejection);
    }
    int separator = decoded.indexOf(':');
    if (separator < 0) {
      return Optional.of(rejection);
    }
    // Evaluate both comparisons to keep timing independent of which part is wrong.
    boolean userMatches =
        constantTimeEquals(decoded.substring(0, separator), auth.getBasicUsername());
    boolean passwordMatches =
        constantTimeEquals(decoded.substring(separator + 1), auth.getBasicPassword());
    return userMatches && passwordMatches ? Optional.empty() : Optional.of(rejection);
  }

  private static String credentials(IncomingRequest request, String scheme) {
    String header = request.headers().getFirst(HttpHeaders.AUTHORIZATION);
    if (header == null || !header.regionMatches(true, 0, scheme, 0, scheme.length())) {
      return null;
    }
    String value = header.substring(scheme.length()).strip();
    return value.isEmpty() ? null : value;
  }

  private static boolean constantTimeEquals(String provided, String expected) {
    if (provided == null || expected == null) {
      return false;
    }
    return MessageDigest.isEqual(
        provided.getBytes(StandardCharsets.UTF_8), expected.getBytes(StandardCharsets.UTF_8));
  }
}
