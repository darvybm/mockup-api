import { describe, expect, it } from "vitest";

import { isValidPathTemplate } from "./endpoint-schema";

describe("isValidPathTemplate", () => {
  it("accepts literal segments and named parameters", () => {
    expect(isValidPathTemplate("/pokemon")).toBe(true);
    expect(isValidPathTemplate("/pokemon/{id}/evolutions")).toBe(true);
    expect(isValidPathTemplate("/v1/users/{userId}/orders/{orderId}")).toBe(true);
  });

  it("rejects what the server rejects", () => {
    expect(isValidPathTemplate("pokemon")).toBe(false);
    expect(isValidPathTemplate("/")).toBe(false);
    expect(isValidPathTemplate("/pokemon/")).toBe(false);
    expect(isValidPathTemplate("/pokemon/{id}/{id}")).toBe(false);
    expect(isValidPathTemplate("/poke mon")).toBe(false);
    expect(isValidPathTemplate("/{1id}")).toBe(false);
  });
});
