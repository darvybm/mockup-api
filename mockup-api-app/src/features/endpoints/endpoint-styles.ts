import type { HttpMethod } from "./api";

/** Soft method chips: the method's color as text on a light tint of it. */
export const METHOD_SOFT: Record<HttpMethod, string> = {
  GET: "bg-method-get/12 text-method-get",
  POST: "bg-method-post/12 text-method-post",
  PUT: "bg-method-put/15 text-method-put",
  PATCH: "bg-method-patch/12 text-method-patch",
  DELETE: "bg-method-delete/12 text-method-delete",
};
