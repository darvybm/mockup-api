import { authHeader, type SnippetAuth } from "@/features/endpoints/request-snippet";

import type { StreamSummary } from "./api";

export type SnippetFormat = "shell" | "javascript" | "python";
export const SNIPPET_FORMATS: readonly SnippetFormat[] = ["shell", "javascript", "python"];

/** The command-line tool each channel is tried with. */
export const SHELL_TOOL = { SSE: "curl", WEBSOCKET: "websocat" } as const;

/**
 * Code that connects to a stream and prints each event, in the format asked for. Credentials
 * go as a header with a placeholder; a browser's EventSource cannot send headers, so the
 * JavaScript for SSE reads the stream with fetch when the project asks for them.
 */
export function streamSnippet(
  stream: Pick<StreamSummary, "channel">,
  url: string,
  format: SnippetFormat,
  auth: SnippetAuth | undefined,
): string {
  const header = authHeader(auth);
  if (stream.channel === "SSE") {
    switch (format) {
      case "shell":
        return [
          `curl -N ${url} \\`,
          ...(header ? [`  -H "${header[0]}: ${header[1]}" \\`] : []),
          `  -H "Accept: text/event-stream"`,
        ].join("\n");
      case "javascript":
        return header
          ? [
              `const response = await fetch("${url}", {`,
              `  headers: { "${header[0]}": "${header[1]}", Accept: "text/event-stream" },`,
              `});`,
              `const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();`,
              `for (;;) {`,
              `  const { value, done } = await reader.read();`,
              `  if (done) break;`,
              `  for (const line of value.split("\\n")) {`,
              `    if (line.startsWith("data: ")) console.log(JSON.parse(line.slice(6)));`,
              `  }`,
              `}`,
            ].join("\n")
          : [
              `const source = new EventSource("${url}");`,
              ``,
              `source.onmessage = (message) => {`,
              `  console.log(JSON.parse(message.data));`,
              `};`,
            ].join("\n");
      default:
        return [
          `import json`,
          `import requests`,
          ``,
          `with requests.get(`,
          `    "${url}",`,
          ...(header ? [`    headers={"${header[0]}": "${header[1]}"},`] : []),
          `    stream=True,`,
          `) as response:`,
          `    for line in response.iter_lines(decode_unicode=True):`,
          `        if line.startswith("data: "):`,
          `            print(json.loads(line[6:]))`,
        ].join("\n");
    }
  }
  switch (format) {
    case "shell":
      return header ? `websocat -H="${header[0]}: ${header[1]}" ${url}` : `websocat ${url}`;
    case "javascript":
      return [
        `const socket = new WebSocket("${url}");`,
        ``,
        `socket.onmessage = (message) => {`,
        `  console.log(JSON.parse(message.data));`,
        `};`,
        ...(header ? [``, `// El navegador no envía headers: en Node, pásalos como opción.`] : []),
      ].join("\n");
    default:
      return [
        `import asyncio`,
        `import json`,
        `import websockets`,
        ``,
        `async def main():`,
        `    async with websockets.connect(`,
        `        "${url}",`,
        ...(header ? [`        additional_headers={"${header[0]}": "${header[1]}"},`] : []),
        `    ) as socket:`,
        `        async for message in socket:`,
        `            print(json.loads(message))`,
        ``,
        `asyncio.run(main())`,
      ].join("\n");
  }
}
