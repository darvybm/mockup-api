import {
  authHeader,
  toCurl,
  toFetch,
  toJava,
  toPython,
  type SnippetRequest,
} from "@/features/endpoints/request-snippet";

import type { HttpOperation, StreamOperation } from "./docs-model";

export const LANGUAGES = ["curl", "javascript", "python", "java"] as const;
export type Language = (typeof LANGUAGES)[number];

const LANGUAGE_KEY = "mockupapi:docs-language";

/** The language the code examples start in: the one picked last, cURL at first. */
export function readLanguage(): Language {
  const saved = globalThis.localStorage?.getItem(LANGUAGE_KEY);
  return LANGUAGES.find((language) => language === saved) ?? "curl";
}

export function saveLanguage(language: Language) {
  globalThis.localStorage?.setItem(LANGUAGE_KEY, language);
}

/** The request an operation's examples send: its path with example values and its body. */
export function requestOf(operation: HttpOperation, baseUrl: string): SnippetRequest {
  const path = operation.path.replaceAll(/\{([^}]+)\}/g, "1");
  const query = operation.params
    .filter((param) => param.in === "query")
    .slice(0, 2)
    .map((param) => (param.name === "page" ? "page=1" : param.name === "size" ? "size=20" : ""))
    .filter(Boolean)
    .join("&");
  const headers: [string, string][] = [];
  const credentials = operation.auth ? authHeader(operation.auth) : undefined;
  if (operation.body !== null) headers.push(["Content-Type", "application/json"]);
  if (credentials) headers.push(credentials);
  return {
    method: operation.method,
    url: `${baseUrl}${path}${query ? `?${query}` : ""}`,
    headers,
    body: operation.body ?? undefined,
  };
}

export function httpSnippet(language: Language, request: SnippetRequest): string {
  switch (language) {
    case "javascript":
      return toFetch(request);
    case "python":
      return toPython(request);
    case "java":
      return toJava(request);
    default:
      return toCurl(request);
  }
}

/** How to listen to a stream in each language, with what a client usually reaches for. */
export function streamSnippet(language: Language, operation: StreamOperation, baseUrl: string) {
  const url = `${baseUrl}${operation.path}`;
  const ws = url.replace(/^http/, "ws");
  if (operation.channel === "WEBSOCKET") {
    switch (language) {
      case "javascript":
        return [
          `const socket = new WebSocket(${JSON.stringify(ws)});`,
          "socket.onmessage = (message) => {",
          "  const event = JSON.parse(message.data);",
          "  console.log(event);",
          "};",
        ].join("\n");
      case "python":
        return [
          "import asyncio, json, websockets",
          "",
          "async def main():",
          `    async with websockets.connect(${JSON.stringify(ws)}) as socket:`,
          "        async for message in socket:",
          "            print(json.loads(message))",
          "",
          "asyncio.run(main())",
        ].join("\n");
      case "java":
        return [
          "HttpClient.newHttpClient().newWebSocketBuilder()",
          `    .buildAsync(URI.create(${JSON.stringify(ws)}), new WebSocket.Listener() {`,
          "        public CompletionStage<?> onText(WebSocket socket, CharSequence data, boolean last) {",
          "            System.out.println(data);",
          "            return WebSocket.Listener.super.onText(socket, data, last);",
          "        }",
          "    }).join();",
        ].join("\n");
      default:
        return `websocat ${ws}`;
    }
  }
  switch (language) {
    case "javascript":
      return [
        `const source = new EventSource(${JSON.stringify(url)});`,
        "source.onmessage = (message) => {",
        "  const event = JSON.parse(message.data);",
        "  console.log(event);",
        "};",
      ].join("\n");
    case "python":
      return [
        "import json, requests",
        "",
        `with requests.get(${JSON.stringify(url)}, stream=True) as response:`,
        "    for line in response.iter_lines(decode_unicode=True):",
        '        if line.startswith("data:"):',
        "            print(json.loads(line[5:]))",
      ].join("\n");
    case "java":
      return [
        "HttpClient client = HttpClient.newHttpClient();",
        `HttpRequest request = HttpRequest.newBuilder(URI.create(${JSON.stringify(url)}))`,
        '    .header("Accept", "text/event-stream").build();',
        "client.send(request, HttpResponse.BodyHandlers.ofLines()).body()",
        '    .filter(line -> line.startsWith("data:"))',
        "    .forEach(line -> System.out.println(line.substring(5)));",
      ].join("\n");
    default:
      return `curl -N ${url}`;
  }
}
