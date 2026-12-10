import { describe, expect, it } from "vitest";

import { newField } from "@/features/resources/resource-fields";

import { fromAsyncApi, isAsyncApi, toAsyncApi } from "./asyncapi";
import { piecesOf } from "./document";

const server = { host: "localhost:5173", pathname: "/m/abc", secure: false };

const fieldsOf = (document: ReturnType<typeof fromAsyncApi>) =>
  piecesOf(document).flatMap((item) =>
    item.kind === "stream"
      ? item.spec.fields.map((field) => `${field.name}:${field.type}:${field.generator ?? ""}`)
      : [],
  );

describe("AsyncAPI", () => {
  it("describes a stream as a 3.0 channel with a schema of its fields", () => {
    const document = toAsyncApi({ name: "Tienda", description: null }, server, [
      {
        name: "Pedidos",
        path: "/pedidos",
        channel: "WEBSOCKET",
        eventsPerMinute: 120,
        sample: { id: "1", status: "pagado" },
        fields: [
          newField({ name: "id", type: "UUID" }),
          newField({ name: "status", generator: "oneOf", args: ["nuevo", "pagado"] }),
          newField({ name: "total", type: "NUMBER", required: false }),
        ],
      },
    ]);
    expect(document.asyncapi).toBe("3.0.0");
    expect(document.servers).toEqual({
      websocket: expect.objectContaining({ protocol: "ws", host: "localhost:5173" }),
    });
    expect(document.channels).toMatchObject({
      pedidos: {
        address: "/pedidos",
        messages: {
          event: {
            payload: {
              type: "object",
              required: ["id", "status"],
              properties: {
                id: { type: "string", format: "uuid" },
                status: { type: "string", enum: ["nuevo", "pagado"] },
                total: { type: "number" },
              },
            },
          },
        },
      },
    });
  });

  it("comes back as the same stream", () => {
    const original = [
      newField({ name: "id", type: "UUID" }),
      newField({ name: "status", generator: "oneOf", args: ["nuevo", "pagado"] }),
      newField({ name: "qty", type: "INTEGER" }),
    ];
    const document = toAsyncApi({ name: "Tienda", description: null }, server, [
      {
        name: "Pedidos",
        path: "/pedidos",
        channel: "SSE",
        eventsPerMinute: 30,
        sample: {},
        fields: original,
      },
    ]);
    const back = fromAsyncApi(document);
    const [stream] = piecesOf(back);
    expect(stream).toMatchObject({
      kind: "stream",
      spec: { name: "Pedidos", path: "/pedidos", channel: "SSE", eventsPerMinute: 30 },
    });
    expect(fieldsOf(back)).toEqual(["id:UUID:", "status:STRING:oneOf", "qty:INTEGER:"]);
  });

  it("reads a 2.x document, following its references", () => {
    const document = {
      asyncapi: "2.6.0",
      info: { title: "Tienda", version: "1" },
      servers: { prod: { url: "wss://x", protocol: "wss" } },
      channels: {
        "orders/{id}/created": {
          subscribe: { summary: "Pedido creado", message: { $ref: "#/components/messages/M" } },
        },
      },
      components: {
        messages: { M: { payload: { $ref: "#/components/schemas/Order" } } },
        schemas: {
          Order: {
            type: "object",
            properties: {
              createdAt: { type: "string", format: "date-time" },
              lines: {
                type: "array",
                items: { type: "object", properties: { sku: { type: "string" } } },
              },
              currency: { const: "MXN" },
            },
          },
        },
      },
    };
    expect(isAsyncApi(document)).toBe(true);
    const back = fromAsyncApi(document);
    expect(piecesOf(back)[0]).toMatchObject({
      spec: { name: "Pedido creado", path: "/orders/created", channel: "WEBSOCKET" },
    });
    expect(fieldsOf(back)).toEqual(["createdAt:DATE:", "lines:ARRAY:", "currency:STRING:fixed"]);
  });

  it("does not take a MockupAPI document for an AsyncAPI one", () => {
    expect(isAsyncApi({ mockupapi: 1, kind: "stream" })).toBe(false);
  });
});
