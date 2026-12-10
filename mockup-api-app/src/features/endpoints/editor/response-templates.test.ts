import { describe, expect, it } from "vitest";

import { emptyEndpoint, endpointFormSchema } from "./endpoint-form";
import { duplicateResponse, RESPONSE_TEMPLATES, responseFromTemplate } from "./response-templates";

describe("responseFromTemplate", () => {
  it.each(RESPONSE_TEMPLATES.filter((template) => template !== "blank"))(
    "builds a %s response that passes validation",
    (template) => {
      const values = emptyEndpoint("OK");
      values.pathTemplate = "/pokemon/{id}";
      values.name = "Pokémon";
      values.responses.push(responseFromTemplate(template, "Plantilla", ["id"]));
      expect(endpointFormSchema.safeParse(values).success).toBe(true);
    },
  );

  it("points the 404 rule at the first path parameter", () => {
    const response = responseFromTemplate("notFound", "No encontrado", ["id"]);
    expect(response.rules[0]).toMatchObject({ source: "PATH_PARAM", key: "id" });
  });

  it("falls back to a query rule when the path has no parameters", () => {
    const response = responseFromTemplate("notFound", "No encontrado", []);
    expect(response.rules[0]).toMatchObject({ source: "QUERY", key: "id" });
  });
});

describe("duplicateResponse", () => {
  it("copies a response as a new conditional one", () => {
    const original = responseFromTemplate("forbidden", "Sin permiso", []);
    const copy = duplicateResponse(original, "Copia");
    expect(copy.uid).not.toBe(original.uid);
    expect(copy.defaultResponse).toBe(false);
    expect(copy.rules).toEqual(original.rules);
    expect(copy.rules).not.toBe(original.rules);
  });
});
