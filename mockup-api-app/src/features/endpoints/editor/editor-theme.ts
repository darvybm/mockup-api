import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";
import { EditorView, type Text } from "@uiw/react-codemirror";

/** Colors from the app tokens, so the editor follows the light and dark themes. */
export const editorTheme = EditorView.theme({
  "&": {
    fontSize: "13px",
    backgroundColor: "transparent",
    color: "var(--color-fg)",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-mono)",
    lineHeight: "1.5rem",
  },
  ".cm-content": {
    padding: "12px 0",
    caretColor: "var(--color-brand)",
    // Same text pointer as the other fields (see the cursor note in globals.css).
    cursor: 'url("/cursors/text.svg") 8 12, text',
  },
  ".cm-line": { padding: "0 16px" },
  ".cm-cursor": { borderLeftColor: "var(--color-brand)", borderLeftWidth: "2px" },
  ".cm-gutters": {
    backgroundColor: "var(--color-canvas)",
    color: "var(--color-fg-subtle)",
    // The gutter's own background already sets it apart; a line beside it would be one too many.
    borderRight: "none",
  },
  ".cm-lineNumbers .cm-gutterElement": { padding: "0 8px 0 12px", minWidth: "40px" },
  ".cm-activeLine": {
    backgroundColor: "color-mix(in oklab, var(--color-subtle) 60%, transparent)",
  },
  ".cm-activeLineGutter": { backgroundColor: "var(--color-subtle)", color: "var(--color-fg)" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
    backgroundColor: "color-mix(in oklab, var(--color-brand) 22%, transparent) !important",
  },
  ".cm-matchingBracket": {
    backgroundColor: "var(--color-brand-soft)",
    color: "var(--color-brand-soft-fg)",
    outline: "none",
  },
  ".cm-foldGutter .cm-gutterElement": { padding: "0 4px", cursor: "pointer" },
  ".cm-foldPlaceholder": {
    backgroundColor: "var(--color-subtle)",
    border: "none",
    color: "var(--color-fg-muted)",
    padding: "0 6px",
    borderRadius: "6px",
    cursor: "pointer",
    font: "inherit",
  },
  ".cm-variable": {
    backgroundColor: "var(--color-brand-soft)",
    color: "var(--color-brand-soft-fg)",
    borderRadius: "4px",
    padding: "1px 0",
  },
  ".cm-lintRange-error": {
    backgroundImage: "none",
    textDecoration: "underline wavy var(--color-danger)",
    textUnderlineOffset: "3px",
  },
  ".cm-gutter-lint": { width: "14px" },
  ".cm-lint-marker": { width: "10px", height: "10px" },
  ".cm-tooltip": {
    backgroundColor: "var(--color-surface)",
    border: "1px solid var(--color-line)",
    borderRadius: "12px",
    boxShadow: "var(--shadow-overlay)",
    overflow: "hidden",
  },
  ".cm-tooltip-lint": { padding: "0" },
  ".cm-diagnostic": { padding: "8px 12px", fontFamily: "var(--font-sans)", fontSize: "13px" },
  ".cm-diagnostic-error": { borderLeft: "3px solid var(--color-danger)" },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": {
    fontFamily: "var(--font-mono)",
    fontSize: "12px",
    padding: "6px",
    maxHeight: "16rem",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": {
    padding: "6px 8px",
    borderRadius: "8px",
    color: "var(--color-fg)",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--color-brand-soft)",
    color: "var(--color-brand-soft-fg)",
  },
  ".cm-completionDetail": {
    fontFamily: "var(--font-sans)",
    fontStyle: "normal",
    color: "var(--color-fg-subtle)",
    marginLeft: "12px",
  },
  ".cm-completionIcon": { display: "none" },
});

export const editorHighlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.propertyName, color: "var(--color-method-post)" },
    { tag: tags.string, color: "var(--color-method-get)" },
    { tag: tags.number, color: "var(--color-brand-text)" },
    { tag: [tags.bool, tags.null], color: "var(--color-method-patch)", fontWeight: "500" },
    { tag: [tags.brace, tags.squareBracket, tags.separator], color: "var(--color-fg-subtle)" },
  ]),
);

/** Where a JSON.parse error points, from the engine's message. */
export function errorPosition(error: unknown, doc: Text): number {
  const message = error instanceof Error ? error.message : "";
  const position = /at position (\d+)/.exec(message);
  if (position) return Math.min(Number(position[1]), doc.length);
  const lineColumn = /line (\d+) column (\d+)/.exec(message);
  if (lineColumn) {
    const line = doc.line(Math.min(Number(lineColumn[1]), doc.lines));
    return Math.min(line.from + Number(lineColumn[2]) - 1, line.to);
  }
  return doc.length;
}
