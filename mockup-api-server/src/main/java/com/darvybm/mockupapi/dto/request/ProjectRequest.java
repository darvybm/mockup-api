package com.darvybm.mockupapi.dto.request;

import com.darvybm.mockupapi.model.entity.Project;
import com.darvybm.mockupapi.model.enums.ProjectColor;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.jspecify.annotations.Nullable;

/**
 * Name, description and look of a project. The color comes from a closed palette; the icon is a
 * short key the console maps to a drawing (such as {@code payments}), so its catalog can grow
 * without changes here.
 */
public record ProjectRequest(
    @NotBlank @Size(max = 100) String name,
    @Size(max = 1000) String description,
    @Nullable ProjectColor color,
    @Nullable @Size(max = Project.ICON_MAX_LENGTH) @Pattern(regexp = Project.ICON_PATTERN)
        String icon) {

  public ProjectRequest(String name, String description) {
    this(name, description, null, null);
  }
}
