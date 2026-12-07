package com.darvybm.mockupapi.model.enums;

/**
 * Which authentication an endpoint asks for: the project one, none (public), or its own scheme and
 * credentials.
 */
public enum AuthMode {
  INHERIT,
  NONE,
  CUSTOM
}
