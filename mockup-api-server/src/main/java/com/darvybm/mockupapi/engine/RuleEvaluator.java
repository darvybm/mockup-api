package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.entity.ResponseRule;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;
import org.springframework.stereotype.Component;

/** Evaluates a response rule against a request. */
@Component
public class RuleEvaluator {

  /** Longest input a regex is evaluated against, to bound the cost of complex patterns. */
  static final int MAX_REGEX_INPUT = 10_000;

  public boolean matches(ResponseRule rule, RequestContext context) {
    String actual =
        switch (rule.getSource()) {
          case HEADER -> context.header(rule.getKey());
          case QUERY -> context.queryParam(rule.getKey());
          case PATH_PARAM -> context.pathParam(rule.getKey());
          case BODY -> context.bodyValue(rule.getKey());
        };
    String expected = rule.getValue();

    return switch (rule.getOperator()) {
      case EXISTS -> actual != null;
      case NOT_EXISTS -> actual == null;
      case EQUALS -> actual != null && actual.equals(expected);
      case NOT_EQUALS -> actual == null || !actual.equals(expected);
      case CONTAINS -> actual != null && actual.contains(expected);
      case REGEX -> actual != null && matchesRegex(expected, actual);
    };
  }

  /** Regex rules match when the pattern is found anywhere; anchor it with ^ and $ if needed. */
  private static boolean matchesRegex(String regex, String actual) {
    if (actual.length() > MAX_REGEX_INPUT) {
      return false;
    }
    try {
      return Pattern.compile(regex).matcher(actual).find();
    } catch (PatternSyntaxException e) {
      return false;
    }
  }
}
