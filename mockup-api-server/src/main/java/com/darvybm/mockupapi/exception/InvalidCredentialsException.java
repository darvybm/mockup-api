package com.darvybm.mockupapi.exception;

import org.springframework.http.HttpStatus;

/**
 * Sign-in failed. The message is the same whether the user does not exist, the password is wrong or
 * the account is disabled, so it never reveals which accounts exist.
 */
public class InvalidCredentialsException extends ApplicationException {

  public InvalidCredentialsException() {
    super(
        HttpStatus.UNAUTHORIZED,
        "invalid-credentials",
        "Invalid credentials",
        "Invalid username or password");
  }
}
