package com.darvybm.mockupapi.controller.api;

import com.darvybm.mockupapi.exception.BadRequestException;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;

/**
 * Restricts sorting to an explicit list of properties. Sorting by arbitrary properties would let a
 * client order rows by hidden fields (e.g. {@code owner.passwordHash}) and infer their values.
 */
final class Pagination {

  private Pagination() {}

  static Pageable restrictSort(Pageable pageable, Set<String> sortable) {
    for (Sort.Order order : pageable.getSort()) {
      if (!sortable.contains(order.getProperty())) {
        throw new BadRequestException(
            "Cannot sort by '"
                + order.getProperty()
                + "'. Sortable fields: "
                + String.join(", ", new TreeSet<>(sortable)));
      }
    }
    return pageable;
  }
}
