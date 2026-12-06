package com.darvybm.mockupapi.exception;

import org.springframework.http.HttpStatus;

/** The requested resource does not exist or is not visible to the current user. */
public class ResourceNotFoundException extends ApplicationException {

  public ResourceNotFoundException(String message) {
    super(HttpStatus.NOT_FOUND, "resource-not-found", "Resource not found", message);
  }

  public static ResourceNotFoundException of(String resource, Object id) {
    return new ResourceNotFoundException(resource + " " + id + " was not found");
  }
}
