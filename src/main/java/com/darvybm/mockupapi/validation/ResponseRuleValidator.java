package com.darvybm.mockupapi.validation;

import com.darvybm.mockupapi.model.entity.ResponseRule;
import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

/** Validates {@link ValidResponseRule}. */
public class ResponseRuleValidator implements ConstraintValidator<ValidResponseRule, ResponseRule> {

  /** JSON path subset: {@code $}, {@code $.user.email}, {@code $.items[0].id}. */
  private static final Pattern JSON_PATH =
      Pattern.compile("^\\$(\\.[A-Za-z_][A-Za-z0-9_-]*|\\[\\d+])*$");

  @Override
  public boolean isValid(ResponseRule rule, ConstraintValidatorContext context) {
    if (rule == null || rule.getOperator() == null || rule.getSource() == null) {
      return true;
    }
    RuleOperator operator = rule.getOperator();
    String value = rule.getValue();

    if (operator.requiresValue() && (value == null || value.isEmpty())) {
      return Violations.reject(context, "value", "is required for operator " + operator);
    }
    if (!operator.requiresValue() && value != null && !value.isEmpty()) {
      return Violations.reject(context, "value", "must be empty for operator " + operator);
    }
    if (operator == RuleOperator.REGEX && !compiles(value)) {
      return Violations.reject(context, "value", "must be a valid regular expression");
    }
    if (rule.getSource() == RuleSource.BODY
        && rule.getKey() != null
        && !JSON_PATH.matcher(rule.getKey()).matches()) {
      return Violations.reject(context, "key", "must be a JSON path such as $.user.email");
    }
    return true;
  }

  private static boolean compiles(String regex) {
    try {
      Pattern.compile(regex);
      return true;
    } catch (PatternSyntaxException e) {
      return false;
    }
  }
}
