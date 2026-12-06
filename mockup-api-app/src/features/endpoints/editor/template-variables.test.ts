import { describe, expect, it } from "vitest";

import { hasVariable, withoutVariables } from "./template-variables";

describe("template variables", () => {
  it("detects a variable", () => {
    expect(hasVariable('{ "id": {{request.path.id}} }')).toBe(true);
    expect(hasVariable('{ "id": 1 }')).toBe(false);
  });

  it("reads variables as plain values of the same length", () => {
    const text = '{ "id": {{request.path.id}}, "mail": "{{faker.internet.email}}" }';
    const plain = withoutVariables(text);
    expect(plain).toHaveLength(text.length);
    expect(() => JSON.parse(plain)).not.toThrow();
  });
});
