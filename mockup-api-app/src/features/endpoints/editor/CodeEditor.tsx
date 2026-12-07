import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { json } from "@codemirror/lang-json";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { tags } from "@lezer/highlight";
import { withoutVariables } from "./template-variables";
import CodeMirror, {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  type Extension,
  type Text,
  type ViewUpdate,
} from "@uiw/react-codemirror";

/** Colors from the app tokens, so the editor follows the light and dark themes. */
const theme = EditorView.theme({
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
    borderRight: "1px solid var(--color-line)",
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

const highlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: tags.propertyName, color: "var(--color-method-post)" },
    { tag: tags.string, color: "var(--color-method-get)" },
    { tag: tags.number, color: "var(--color-brand-text)" },
    { tag: [tags.bool, tags.null], color: "var(--color-method-patch)", fontWeight: "500" },
    { tag: [tags.brace, tags.squareBracket, tags.separator], color: "var(--color-fg-subtle)" },
  ]),
);

/** Template variables, such as {{uuid}}, marked as chips inside the text. */
const variableMarks = ViewPlugin.fromClass(
  class {
    decorations;
    private readonly matcher = new MatchDecorator({
      regexp: /\{\{[^{}\n]+\}\}/g,
      decoration: Decoration.mark({ class: "cm-variable" }),
    });

    constructor(view: EditorView) {
      this.decorations = this.matcher.createDeco(view);
    }

    update(update: ViewUpdate) {
      this.decorations = this.matcher.updateDeco(update, this.decorations);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/** Where a JSON.parse error points, from the engine's message. */
function errorPosition(error: unknown, doc: Text): number {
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

/** Marks the first JSON syntax error, reading template variables as plain values. */
function jsonLinter(message: string) {
  return linter(
    (view): Diagnostic[] => {
      const doc = view.state.doc;
      const text = withoutVariables(doc.toString());
      if (text.trim() === "") return [];
      try {
        JSON.parse(text);
        return [];
      } catch (error) {
        const at = errorPosition(error, doc);
        return [{ from: at, to: Math.min(at + 1, doc.length), severity: "error", message }];
      }
    },
    { delay: 300 },
  );
}

export interface Variable {
  name: string;
  detail: string;
}

/** Suggests variables after "{{", and swallows the closing braces the editor already added. */
function variableCompletions(variables: Variable[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const word = context.matchBefore(/\{\{[\w.-]*/);
    if (!word) return null;
    const options: Completion[] = variables.map((variable) => ({
      label: `{{${variable.name}}}`,
      detail: variable.detail,
      apply: (view, completion, from, to) => {
        const after = view.state.sliceDoc(to, to + 2);
        const closing = after.startsWith("}}") ? 2 : after.startsWith("}") ? 1 : 0;
        view.dispatch({
          changes: { from, to: to + closing, insert: completion.label },
          selection: { anchor: from + completion.label.length },
        });
      },
    }));
    return { from: word.from, options, validFor: /^\{\{[\w.-]*$/ };
  };
}

/** Read-only code with the same look as the editor: line numbers, folding and highlighting. */
export function CodeViewer({
  value,
  language,
  label,
  maxHeight = "32rem",
}: {
  value: string;
  language: "json" | "text";
  label: string;
  maxHeight?: string;
}) {
  const extensions: Extension[] = [
    theme,
    highlight,
    EditorView.contentAttributes.of({ "aria-label": label }),
  ];
  if (language === "json") extensions.push(json());
  return (
    <CodeMirror
      value={value}
      editable={false}
      readOnly
      theme="none"
      extensions={extensions}
      maxHeight={maxHeight}
      basicSetup={{
        autocompletion: false,
        highlightActiveLine: false,
        highlightActiveLineGutter: false,
        foldGutter: language === "json",
        bracketMatching: true,
        searchKeymap: true,
      }}
      className="min-w-0 flex-1 overflow-hidden rounded-xl border border-line [&_.cm-editor]:rounded-xl"
    />
  );
}

/**
 * A code editor for response bodies: line numbers, folding, bracket matching, JSON highlighting
 * and errors marked in place, and template variables with autocomplete after "{{".
 */
export function CodeEditor({
  value,
  onChange,
  onBlur,
  language,
  errorMessage,
  variables,
  onReady,
  label,
  invalid,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  language: "json" | "text";
  /** Message for a JSON syntax error marked in the text. */
  errorMessage: string;
  variables: Variable[];
  onReady?: (view: EditorView) => void;
  label: string;
  invalid?: boolean;
}) {
  const extensions: Extension[] = [
    theme,
    highlight,
    variableMarks,
    autocompletion({ override: [variableCompletions(variables)], icons: false }),
    EditorView.contentAttributes.of({
      "aria-label": label,
      "aria-invalid": invalid ? "true" : "false",
    }),
  ];
  if (language === "json") extensions.push(json(), jsonLinter(errorMessage), lintGutter());

  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      onBlur={onBlur}
      onCreateEditor={onReady}
      theme="none"
      extensions={extensions}
      minHeight="16rem"
      maxHeight="36rem"
      placeholder='{ "id": 1 }'
      basicSetup={{
        autocompletion: false,
        highlightActiveLine: true,
        highlightActiveLineGutter: true,
        foldGutter: true,
        bracketMatching: true,
        closeBrackets: true,
        indentOnInput: true,
        searchKeymap: true,
        tabSize: 2,
      }}
      className="min-w-0 flex-1 [&_.cm-editor]:rounded-b-xl"
    />
  );
}
