import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { App } from "./App";

describe("App", () => {
  it("renders the brand and the primary action", () => {
    render(<App />);

    expect(screen.getAllByRole("img", { name: "MockupAPI" })).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Base del frontend lista");
    expect(screen.getByRole("button", { name: "Entrar a la consola" })).toBeEnabled();
  });
});
