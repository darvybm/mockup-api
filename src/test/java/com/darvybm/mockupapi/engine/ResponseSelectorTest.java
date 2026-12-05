package com.darvybm.mockupapi.engine;

import static com.darvybm.mockupapi.engine.EngineTestData.headers;
import static com.darvybm.mockupapi.engine.EngineTestData.request;
import static org.assertj.core.api.Assertions.assertThat;

import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.entity.ResponseRule;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import com.darvybm.mockupapi.model.enums.MatchMode;
import com.darvybm.mockupapi.model.enums.RuleOperator;
import com.darvybm.mockupapi.model.enums.RuleSource;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;

class ResponseSelectorTest {

  private final ResponseSelector selector = new ResponseSelector(new RuleEvaluator());

  private static EndpointResponse conditional(
      String name, int priority, MatchMode mode, ResponseRule... rules) {
    EndpointResponse response = new EndpointResponse(name, false, 200);
    response.setPriority(priority);
    response.setMatchMode(mode);
    for (ResponseRule rule : rules) {
      response.addRule(rule);
    }
    return response;
  }

  private static ResponseRule header(String name, String value) {
    return new ResponseRule(RuleSource.HEADER, name, RuleOperator.EQUALS, value);
  }

  private static RequestContext withHeaders(HttpHeaders headers) {
    return new RequestContext(request("GET", "/books", headers, Map.of(), null), Map.of());
  }

  private MockEndpoint endpoint(EndpointResponse... conditionals) {
    MockEndpoint endpoint = new MockEndpoint("Books", HttpMethod.GET, "/books");
    endpoint.addResponse(new EndpointResponse("Default", true, 200));
    for (EndpointResponse response : conditionals) {
      endpoint.addResponse(response);
    }
    return endpoint;
  }

  @Test
  void fallsBackToDefaultWhenNoRuleMatches() {
    MockEndpoint endpoint =
        endpoint(conditional("Admin", 1, MatchMode.ALL, header("X-Role", "admin")));

    assertThat(selector.select(endpoint, withHeaders(new HttpHeaders())).getName())
        .isEqualTo("Default");
  }

  @Test
  void picksTheMatchingResponseWithLowestPriority() {
    MockEndpoint endpoint =
        endpoint(
            conditional("Second", 5, MatchMode.ALL, header("X-Role", "admin")),
            conditional("First", 1, MatchMode.ALL, header("X-Role", "admin")));

    assertThat(selector.select(endpoint, withHeaders(headers("X-Role", "admin"))).getName())
        .isEqualTo("First");
  }

  @Test
  void allModeRequiresEveryRule() {
    MockEndpoint endpoint =
        endpoint(conditional("Both", 1, MatchMode.ALL, header("A", "1"), header("B", "2")));
    HttpHeaders onlyA = headers("A", "1");

    assertThat(selector.select(endpoint, withHeaders(onlyA)).getName()).isEqualTo("Default");
  }

  @Test
  void anyModeRequiresOneRule() {
    MockEndpoint endpoint =
        endpoint(conditional("Either", 1, MatchMode.ANY, header("A", "1"), header("B", "2")));

    assertThat(selector.select(endpoint, withHeaders(headers("B", "2"))).getName())
        .isEqualTo("Either");
  }
}
