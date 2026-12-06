package com.darvybm.mockupapi.validation;

import java.util.Locale;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** JSON helpers shared by validators. */
public final class JsonSupport {

  private static final JsonMapper MAPPER = JsonMapper.builder().build();

  private JsonSupport() {}

  /** Returns whether the given text is a single well-formed JSON value. */
  public static boolean isValidJson(String text) {
    if (text == null || text.isBlank()) {
      return false;
    }
    try {
      MAPPER.readTree(text);
      return true;
    } catch (JacksonException e) {
      return false;
    }
  }

  /**
   * Returns whether a media type denotes JSON, e.g. application/json or application/problem+json.
   */
  public static boolean isJsonContentType(String contentType) {
    if (contentType == null) {
      return false;
    }
    String mediaType = contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT);
    return mediaType.equals("application/json") || mediaType.endsWith("+json");
  }
}
