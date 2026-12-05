package com.darvybm.mockupapi.engine;

import org.springframework.http.HttpHeaders;

/** The response produced by the engine for an incoming request. */
public record EngineResponse(int status, HttpHeaders headers, byte[] body) {}
