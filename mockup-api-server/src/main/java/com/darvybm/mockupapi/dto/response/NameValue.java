package com.darvybm.mockupapi.dto.response;

/** A header or query parameter, in the order it was sent. */
public record NameValue(String name, String value) {}
