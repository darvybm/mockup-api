package com.darvybm.mockupapi.engine;

import com.darvybm.mockupapi.model.entity.EndpointResponse;
import com.darvybm.mockupapi.model.entity.MockEndpoint;
import com.darvybm.mockupapi.model.enums.HttpMethod;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;

/** Builders for engine unit tests. */
final class EngineTestData {

  private EngineTestData() {}

  static MockEndpoint endpoint(HttpMethod method, String path) {
    MockEndpoint endpoint = new MockEndpoint(method + " " + path, method, path);
    endpoint.addResponse(new EndpointResponse("OK", true, 200));
    return endpoint;
  }

  static IncomingRequest request(String method, String path) {
    return request(method, path, new HttpHeaders(), Map.of(), null);
  }

  static IncomingRequest request(
      String method,
      String path,
      HttpHeaders headers,
      Map<String, List<String>> query,
      String body) {
    return new IncomingRequest(method, path, headers, query, body);
  }

  static HttpHeaders headers(String name, String value) {
    HttpHeaders headers = new HttpHeaders();
    headers.set(name, value);
    return headers;
  }
}
