import { describe, expect, it } from "vitest";

import {
  contentProblems,
  previewOf,
  renderTemplate,
  templateOf,
  variantFor,
} from "./webhook-content";

const event = {
  id: "evt_1",
  type: "payment.succeeded",
  at: new Date("2026-01-01T00:00:00Z"),
  data: { amount: 1999, customer: { email: "ana@example.com" } },
};

const content = {
  eventType: "payment.succeeded",
  envelope: "MOCKUPAPI" as const,
  body: null,
  headers: {},
  manualData: {},
  variants: [
    {
      id: "v1",
      name: "Rechazado",
      matchMode: "ALL" as const,
      rules: [{ id: "r1", key: "$.amount", operator: "REGEX" as const, value: "99$" }],
      eventType: "payment.failed",
      body: null,
    },
  ],
};

describe("renderTemplate", () => {
  it("keeps the JSON type of a variable alone in a string or outside one", () => {
    const out = renderTemplate('{"amount": "{{data.amount}}", "data": {{data}}}', event);
    expect(JSON.parse(out)).toEqual({ amount: 1999, data: event.data });
  });

  it("writes a variable inside a longer string as text", () => {
    const out = renderTemplate('{"text": "Hola {{data.customer.email}} ({{event.id}})"}', event);
    expect(JSON.parse(out)).toEqual({ text: "Hola ana@example.com (evt_1)" });
  });

  it("sends null for a missing variable outside a string", () => {
    expect(JSON.parse(renderTemplate('{"x": "{{data.nope}}"}', event))).toEqual({ x: null });
  });

  it("renders each envelope's template as valid JSON", () => {
    for (const envelope of ["MOCKUPAPI", "STRIPE", "NONE"] as const) {
      expect(() => JSON.parse(renderTemplate(templateOf(envelope), event))).not.toThrow();
    }
  });
});

describe("variants", () => {
  it("picks the first variant whose rules hold", () => {
    expect(variantFor(content, event.data)?.id).toBe("v1");
    expect(variantFor(content, { amount: 1000 })).toBeNull();
  });

  it("previews the variant's event type", () => {
    expect(previewOf(content, event).type).toBe("payment.failed");
    expect(previewOf(content, event, null).type).toBe("payment.succeeded");
  });

  it("reports rules that cannot be read", () => {
    const broken = {
      ...content,
      variants: [
        {
          ...content.variants[0]!,
          rules: [{ id: "r1", key: "amount", operator: "REGEX" as const, value: "(" }],
        },
      ],
    };
    expect(contentProblems(broken).map((problem) => problem.at)).toEqual(["ruleKey", "ruleValue"]);
  });
});
