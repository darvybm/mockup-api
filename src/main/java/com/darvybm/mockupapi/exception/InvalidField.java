package com.darvybm.mockupapi.exception;

/** A single validation error, bound to a field path such as {@code settings.defaultDelayMs}. */
public record InvalidField(String field, String message) {}
