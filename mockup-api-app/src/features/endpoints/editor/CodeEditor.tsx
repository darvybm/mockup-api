import {
  autocompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { json } from "@codemirror/lang-json";
import { codeFolding, foldEffect } from "@codemirror/language";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import { editorHighlight, editorTheme, errorPosition } from "./editor-theme";
import { withoutVariables } from "./template-variables";
import CodeMirror, {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  type Extension,
  type ViewUpdate,
} from "@uiw/react-codemirror";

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
  wrap = false,
  fill = false,
  frameless = false,
  folded,
}: {
  value: string;
  language: "json" | "text";
  label: string;
  /** Ranges that start folded, such as long lists; each opens with a click. */
  folded?: (text: string) => { from: number; to: number; label?: string }[];
  maxHeight?: string;
  /** Breaks long lines instead of scrolling sideways. */
  wrap?: boolean;
  /** Fills the panel it sits in, without a frame of its own. */
  fill?: boolean;
  /** Keeps its height limit but drops its frame, for panels that draw their own. */
  frameless?: boolean;
}) {
  const extensions: Extension[] = [
    editorTheme,
    editorHighlight,
    EditorView.contentAttributes.of({ "aria-label": label }),
  ];
  if (language === "json") extensions.push(json());
  if (wrap) extensions.push(EditorView.lineWrapping);
  // Each fold shows its own label, such as how many records it hides, instead of "…".
  const folds = folded?.(value) ?? [];
  const labels = new Map(folds.map((range) => [range.from, range.label ?? "…"]));
  if (folded) {
    extensions.push(
      codeFolding({
        preparePlaceholder: (_state, range) => labels.get(range.from) ?? "…",
        placeholderDOM: (_view, onclick, prepared: string) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "cm-foldPlaceholder";
          button.textContent = prepared;
          button.addEventListener("click", onclick);
          return button;
        },
      }),
    );
  }
  return (
    <CodeMirror
      value={value}
      onCreateEditor={(view) => {
        if (folds.length > 0)
          view.dispatch({ effects: folds.map(({ from, to }) => foldEffect.of({ from, to })) });
      }}
      editable={false}
      readOnly
      theme="none"
      extensions={extensions}
      maxHeight={fill ? undefined : maxHeight}
      height={fill ? "100%" : undefined}
      basicSetup={{
        autocompletion: false,
        highlightActiveLine: false,
        highlightActiveLineGutter: false,
        foldGutter: language === "json",
        bracketMatching: true,
        searchKeymap: true,
      }}
      className={
        fill || frameless
          ? "min-h-0 min-w-0 flex-1 overflow-hidden"
          : "min-w-0 flex-1 overflow-hidden rounded-xl border border-line [&_.cm-editor]:rounded-xl"
      }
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
    editorTheme,
    editorHighlight,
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
