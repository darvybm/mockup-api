import type { Outgoing } from "./console-request";

export const CODE_FORMATS = ["curl", "fetch", "axios"] as const;
export type CodeFormat = (typeof CODE_FORMATS)[number];

const shellQuote = (text: string) => `'${text.replaceAll("'", String.raw`'\''`)}'`;

/** The body as code: a parsed object when it is JSON, otherwise the text as it is. */
function bodyLiteral(body: string): { json: boolean; text: string } {
  try {
    return { json: true, text: JSON.stringify(JSON.parse(body), null, 2) };
  } catch {
    return { json: false, text: JSON.stringify(body) };
  }
}

const indent = (text: string, spaces: number) => text.replaceAll("\n", `\n${" ".repeat(spaces)}`);

function headersObject(headers: [string, string][], spaces: number) {
  if (headers.length === 0) return "{}";
  const pad = " ".repeat(spaces + 2);
  const lines = headers.map(
    ([name, value]) => `${pad}${JSON.stringify(name)}: ${JSON.stringify(value)},`,
  );
  return `{\n${lines.join("\n")}\n${" ".repeat(spaces)}}`;
}

/** The request as code to paste in a terminal or a project, with the absolute URL. */
export function toCode(format: CodeFormat, request: Outgoing, origin: string): string {
  const url = `${origin}${request.url}`;
  if (format === "curl") {
    const lines = [`curl -X ${request.method} ${shellQuote(url)}`];
    for (const [name, value] of request.headers)
      lines.push(`  -H ${shellQuote(`${name}: ${value}`)}`);
    if (request.body !== undefined) lines.push(`  -d ${shellQuote(request.body)}`);
    return lines.join(" \\\n");
  }

  const body = request.body === undefined ? undefined : bodyLiteral(request.body);
  if (format === "fetch") {
    const options = [`  method: ${JSON.stringify(request.method)},`];
    if (request.headers.length > 0)
      options.push(`  headers: ${headersObject(request.headers, 2)},`);
    if (body) {
      options.push(
        body.json ? `  body: JSON.stringify(${indent(body.text, 2)}),` : `  body: ${body.text},`,
      );
    }
    return [
      `const response = await fetch(${JSON.stringify(url)}, {`,
      ...options,
      "});",
      "const data = await response.json();",
    ].join("\n");
  }

  const options = [
    `  method: ${JSON.stringify(request.method.toLowerCase())},`,
    `  url: ${JSON.stringify(url)},`,
  ];
  if (request.headers.length > 0) options.push(`  headers: ${headersObject(request.headers, 2)},`);
  if (body) options.push(`  data: ${indent(body.text, 2)},`);
  return ["const { data } = await axios({", ...options, "});"].join("\n");
}
