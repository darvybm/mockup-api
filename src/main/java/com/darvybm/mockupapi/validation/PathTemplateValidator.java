package com.darvybm.mockupapi.validation;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.HashSet;
import java.util.Set;
import java.util.regex.Pattern;

/** Validates {@link ValidPathTemplate}. Null values are considered valid. */
public class PathTemplateValidator implements ConstraintValidator<ValidPathTemplate, String> {

  static final int MAX_SEGMENTS = 20;

  private static final Pattern LITERAL_SEGMENT = Pattern.compile("[A-Za-z0-9._~-]+");
  private static final Pattern PARAM_SEGMENT = Pattern.compile("\\{([A-Za-z][A-Za-z0-9_]*)}");

  @Override
  public boolean isValid(String value, ConstraintValidatorContext context) {
    if (value == null || value.equals("/")) {
      return true;
    }
    if (!value.startsWith("/") || value.endsWith("/")) {
      return false;
    }

    String[] segments = value.substring(1).split("/", -1);
    if (segments.length > MAX_SEGMENTS) {
      return false;
    }

    Set<String> paramNames = new HashSet<>();
    for (String segment : segments) {
      var param = PARAM_SEGMENT.matcher(segment);
      if (param.matches()) {
        if (!paramNames.add(param.group(1))) {
          return false;
        }
      } else if (!LITERAL_SEGMENT.matcher(segment).matches()) {
        return false;
      }
    }
    return true;
  }
}
