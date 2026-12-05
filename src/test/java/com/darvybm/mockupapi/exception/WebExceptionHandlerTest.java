package com.darvybm.mockupapi.exception;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.servlet.ModelAndView;

class WebExceptionHandlerTest {

  private final WebExceptionHandler handler = new WebExceptionHandler();

  @Test
  void domainExceptionRendersItsStatusPageWithMessage() {
    var response = new MockHttpServletResponse();

    ModelAndView page =
        handler.handleApplicationException(ResourceNotFoundException.of("Project", 7), response);

    assertThat(response.getStatus()).isEqualTo(404);
    assertThat(page.getViewName()).isEqualTo("error/404");
    assertThat(page.getModel()).containsEntry("message", "Project 7 was not found");
  }

  @Test
  void statusWithoutDedicatedPageUsesGenericPage() {
    var response = new MockHttpServletResponse();

    ModelAndView page =
        handler.handleApplicationException(new ConflictException("Duplicate name"), response);

    assertThat(response.getStatus()).isEqualTo(409);
    assertThat(page.getViewName()).isEqualTo("error/error");
  }

  @Test
  void accessDeniedRendersForbiddenPage() {
    var response = new MockHttpServletResponse();

    ModelAndView page = handler.handleAccessDenied(new AccessDeniedException("x"), response);

    assertThat(response.getStatus()).isEqualTo(403);
    assertThat(page.getViewName()).isEqualTo("error/403");
  }

  @Test
  void springMvcExceptionKeepsItsStatus() {
    var response = new MockHttpServletResponse();

    ModelAndView page =
        handler.handleOther(new HttpRequestMethodNotSupportedException("DELETE"), response);

    assertThat(response.getStatus()).isEqualTo(405);
    assertThat(page.getViewName()).isEqualTo("error/error");
  }

  @Test
  void unexpectedExceptionRendersGenericServerErrorWithoutMessage() {
    var response = new MockHttpServletResponse();

    ModelAndView page = handler.handleOther(new IllegalStateException("secret"), response);

    assertThat(response.getStatus()).isEqualTo(500);
    assertThat(page.getViewName()).isEqualTo("error/500");
    assertThat(page.getModel()).doesNotContainKey("message");
  }
}
