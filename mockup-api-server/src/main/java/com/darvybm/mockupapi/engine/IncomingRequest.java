package com.darvybm.mockupapi.engine;

import java.util.List;
import java.util.Map;
import org.springframework.http.HttpHeaders;

/**
 * A call received on a mock API, independent of the servlet API.
 *
 * @param method HTTP method as sent by the client, upper case
 * @param path path relative to the project root, e.g. {@code /books/42}; never empty
 * @param headers request headers (case-insensitive)
 * @param query query parameters
 * @param body raw body, or {@code null} when absent
 */
public record IncomingRequest(
    String method,
    String path,
    HttpHeaders headers,
    Map<String, List<String>> query,
    String body) {}
