import {
  autocompletion,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { json } from "@codemirror/lang-json";
import { linter, lintGutter, type Diagnostic } from "@codemirror/lint";
import CodeMirror, {
  Decoration,
  EditorView,
  MatchDecorator,
  ViewPlugin,
  type ViewUpdate,
} from "@uiw/react-codemirror";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { cn } from "@/lib/cn";

import {
  editorHighlight,
  editorTheme,
  errorPosition,
} from "@/features/endpoints/editor/editor-theme";

import { locate, type TemplateIssue } from "./template";

/** Generator calls, such as "$commerce.price(5, 60)", marked as chips inside the text. */
const callMarks = ViewPlugin.fromClass(
  class {
    decorations;
    private readonly matcher = new MatchDecorator({
      regexp: /\$(?!\$)[A-Za-z][\w.]*(?:\([^"\n]*\))?(?:\|unique)?/g,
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

/** The latest value of something, for extensions set up once. */
function useLatest<T>(value: T) {
  const [ref] = useState(() => ({ current: value }));
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

export interface TemplateCompletion {
  /** What is written after "$", such as "commerce.price". */
  call: string;
  detail: string;
}

/**
 * The object template in a code editor: JSON highlighting, generator calls marked as chips,
 * suggestions after "$", and what is wrong marked in place.
 */
export function TemplateEditor({
  value,
  onChange,
  check,
  message,
  completions,
  snippets,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  /** What is wrong with a text. */
  check: (text: string) => TemplateIssue[];
  /** How an issue reads. */
  message: (issue: TemplateIssue) => string;
  completions: TemplateCompletion[];
  /** Calls one click away above the editor, such as "uuid" or "number.int(1, 100)". */
  snippets: string[];
  label: string;
}) {
  const { t } = useTranslation();
  const latest = useLatest({ check, message, completions });
  const [view, setView] = useState<EditorView | null>(null);

  // A call goes in at the cursor, quoted when it starts a value ("id": |).
  const insert = (call: string) => {
    if (!view) return;
    const { from, to } = view.state.selection.main;
    const before = view.state.sliceDoc(Math.max(0, from - 40), from).trimEnd();
    const text = /[:[,]$/.test(before) ? `"$${call}"` : `$${call}`;
    view.dispatch({
      changes: { from, to, insert: text },
      // With nothing after the "$" the cursor stays inside the quotes, ready to type.
      selection: { anchor: from + text.length - (call === "" && text.endsWith('"') ? 1 : 0) },
    });
    view.focus();
  };

  // "All" types a "$" and opens the suggestions, as typing it would.
  const showAll = () => {
    if (!view) return;
    insert("");
    startCompletion(view);
  };

  const chip =
    "rounded-full border border-line-strong px-2.5 py-1 font-mono text-[11px] text-fg-muted transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand-text";

  const extensions = useMemo(
    () => [
      editorTheme,
      editorHighlight,
      json(),
      callMarks,
      lintGutter(),
      linter(
        (editor): Diagnostic[] => {
          const doc = editor.state.doc;
          const text = doc.toString();
          return latest.current.check(text).map((issue) => {
            const from =
              issue.code === "syntax"
                ? errorPosition(new Error(issue.detail), doc)
                : locate(text, issue.path);
            const line = doc.lineAt(Math.min(from, doc.length));
            return {
              from,
              to: Math.max(Math.min(line.to, doc.length), Math.min(from + 1, doc.length)),
              severity: "error",
              message: latest.current.message(issue),
            };
          });
        },
        { delay: 250 },
      ),
      autocompletion({
        icons: false,
        override: [
          (context: CompletionContext): CompletionResult | null => {
            const word = context.matchBefore(/\$[\w.]*/);
            if (!word) return null;
            const options: Completion[] = latest.current.completions.map((completion) => ({
              label: `$${completion.call}`,
              detail: completion.detail,
            }));
            return { from: word.from, options, validFor: /^\$[\w.]*$/ };
          },
        ],
      }),
      EditorView.contentAttributes.of({ "aria-label": label }),
    ],
    [latest, label],
  );

  return (
    <div className="flex flex-col gap-3">
      {snippets.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-fg-muted">
            {t("resources.template.suggestions")}
          </span>
          {snippets.map((call) => (
            <button
              key={call}
              type="button"
              onClick={() => insert(call)}
              title={t("resources.template.insert")}
              className={chip}
            >
              ${call}
            </button>
          ))}
          <button type="button" onClick={showAll} className={cn(chip, "font-sans text-fg")}>
            {t("resources.template.all")}
          </button>
        </div>
      )}
      <div className="overflow-hidden rounded-2xl bg-surface shadow-card">
        <CodeMirror
          value={value}
          onChange={onChange}
          onCreateEditor={setView}
          theme="none"
          extensions={extensions}
          minHeight="20rem"
          maxHeight="40rem"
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
        />
      </div>
    </div>
  );
}
