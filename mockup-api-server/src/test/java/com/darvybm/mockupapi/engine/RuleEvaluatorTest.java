package com.darvybm.mockupapi.engine;

import static com.darvybm.mockupapi.engine.EngineTestData.headers;
import static com.darvybm.mockupapi.engine.EngineTestData.request;
import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.model.entity.ResponseRule;
import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class RuleEvaluatorTest {

  private final RuleEvaluator evaluator = new RuleEvaluator();

  private final RequestContext context =
      new RequestContext(
          request(
              "POST",
              "/orders/7",
              headers("X-Role", "admin"),
              Map.of("status", List.of("paid", "ignored")),
              """
              {"customer": {"email": "ana@example.com", "vip": true},
               "items": [{"sku": "BK-1", "qty": 2}], "note": null}
              """),
          Map.of("orderId", "7"));

  private boolean evaluate(RuleSource source, String key, RuleOperator operator, String value) {
    return evaluator.matches(new ResponseRule(source, key, operator, value), context);
  }

  @Test
  void readsEachSource() {
    assertThat(evaluate(RuleSource.HEADER, "x-role", RuleOperator.EQUALS, "admin")).isTrue();
    assertThat(evaluate(RuleSource.QUERY, "status", RuleOperator.EQUALS, "paid")).isTrue();
    assertThat(evaluate(RuleSource.PATH_PARAM, "orderId", RuleOperator.EQUALS, "7")).isTrue();
    assertThat(
            evaluate(RuleSource.BODY, "$.customer.email", RuleOperator.EQUALS, "ana@example.com"))
        .isTrue();
  }

  @Test
  void resolvesNestedBodyPaths() {
    assertThat(evaluate(RuleSource.BODY, "$.items[0].sku", RuleOperator.EQUALS, "BK-1")).isTrue();
    assertThat(evaluate(RuleSource.BODY, "$.items[0].qty", RuleOperator.EQUALS, "2")).isTrue();
    assertThat(evaluate(RuleSource.BODY, "$.customer.vip", RuleOperator.EQUALS, "true")).isTrue();
    assertThat(evaluate(RuleSource.BODY, "$.items[5].sku", RuleOperator.EXISTS, null)).isFalse();
    assertThat(evaluate(RuleSource.BODY, "$.note", RuleOperator.NOT_EXISTS, null)).isTrue();
  }

  @Test
  void appliesEachOperator() {
    assertThat(evaluate(RuleSource.HEADER, "X-Role", RuleOperator.NOT_EQUALS, "guest")).isTrue();
    assertThat(evaluate(RuleSource.HEADER, "X-Role", RuleOperator.CONTAINS, "dmi")).isTrue();
    assertThat(evaluate(RuleSource.HEADER, "X-Role", RuleOperator.REGEX, "^ad.*n$")).isTrue();
    assertThat(evaluate(RuleSource.HEADER, "X-Role", RuleOperator.EXISTS, null)).isTrue();
    assertThat(evaluate(RuleSource.HEADER, "X-Missing", RuleOperator.NOT_EXISTS, null)).isTrue();
  }

  @Test
  void missingValuesOnlySatisfyNegativeOperators() {
    assertThat(evaluate(RuleSource.HEADER, "X-Missing", RuleOperator.EQUALS, "x")).isFalse();
    assertThat(evaluate(RuleSource.HEADER, "X-Missing", RuleOperator.CONTAINS, "x")).isFalse();
    assertThat(evaluate(RuleSource.HEADER, "X-Missing", RuleOperator.REGEX, ".*")).isFalse();
    assertThat(evaluate(RuleSource.HEADER, "X-Missing", RuleOperator.NOT_EQUALS, "x")).isTrue();
  }

  @Test
  void regexMatchesAnywhereUnlessAnchored() {
    assertThat(evaluate(RuleSource.HEADER, "X-Role", RuleOperator.REGEX, "dm")).isTrue();
    assertThat(evaluate(RuleSource.HEADER, "X-Role", RuleOperator.REGEX, "^dm$")).isFalse();
  }

  @Test
  void nonJsonBodyHasNoBodyValues() {
    RequestContext plain =
        new RequestContext(
            request("POST", "/x", headers("A", "b"), Map.of(), "not json"), Map.of());

    assertThat(
            evaluator.matches(
                new ResponseRule(RuleSource.BODY, "$.a", RuleOperator.EXISTS, null), plain))
        .isFalse();
  }
}
