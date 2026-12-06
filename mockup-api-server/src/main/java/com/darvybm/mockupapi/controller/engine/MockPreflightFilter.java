package com.darvybm.mockupapi.controller.engine;

import com.darvybm.mockupapi.engine.MockEngine;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Hands CORS preflight requests on mock APIs to the engine. Spring MVC answers every preflight
 * itself before reaching a controller, which would ignore each project's CORS policy.
 */
@Component
@RequiredArgsConstructor
public class MockPreflightFilter extends OncePerRequestFilter {

  private final MockEngine engine;
  private final MockRequestAdapter adapter;

  @Override
  protected boolean shouldNotFilter(HttpServletRequest request) {
    return !CorsUtils.isPreFlightRequest(request) || adapter.target(request).isEmpty();
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    MockRequestAdapter.Target target = adapter.target(request).orElseThrow();
    adapter.write(
        engine.handle(target.publicId(), adapter.toIncoming(request, target.path(), new byte[0])),
        response);
  }
}
