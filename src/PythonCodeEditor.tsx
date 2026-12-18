import { memo, useEffect, useRef, useState } from "react";
import {
  Compartment,
  EditorState,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
  insertNewlineAndIndent,
} from "@codemirror/commands";
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
  defaultHighlightStyle,
} from "@codemirror/language";
import { python } from "@codemirror/lang-python";
import {
  autocompletion,
  completionKeymap,
  closeBrackets,
  closeBracketsKeymap,
} from "@codemirror/autocomplete";
import {
  search,
  searchKeymap,
} from "@codemirror/search";

type PythonCodeEditorProps = {
  value: string;
  onChange: (value: string) => void;
  onSave?: () => void;
  breakpoints?: number[];
  onToggleBreakpoint?: (line: number) => void;
  activeLine?: number | null;
  readOnly?: boolean;
  focusLine?: number | null;
};

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    minHeight: "0",
    backgroundColor: "#0b101b",
    color: "#e2e8f0",
    fontSize: "16px",
  },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
    lineHeight: "1.8",
  },
  ".cm-content": {
    padding: "16px 12px",
    caretColor: "#67e8f9",
  },
  ".cm-gutters": {
    backgroundColor: "rgba(255,255,255,.018)",
    color: "#64718a",
    borderRight: "1px solid rgba(151,170,211,.1)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    minWidth: "48px",
    padding: "0 10px",
    cursor: "pointer",
  },
  ".cm-activeLine": {
    backgroundColor: "rgba(139,92,246,.09)",
  },
  ".cm-activeLineGutter": {
    backgroundColor: "rgba(139,92,246,.2)",
    color: "#e0d5ff",
  },
  ".cm-cursor": {
    borderLeftColor: "#67e8f9",
  },
  ".cm-selectionBackground": {
    backgroundColor: "rgba(129,140,248,.32) !important",
  },
  "&.cm-focused": {
    outline: "none",
  },
  ".cm-tooltip": {
    border: "1px solid #35415b",
    backgroundColor: "#111827",
    color: "#e2e8f0",
  },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "#312e81",
  },
  ".cm-foldGutter .cm-gutterElement": {
    color: "#8491aa",
  },
  ".cv-execution-line": {
    backgroundColor: "rgba(139,92,246,.20)",
    borderLeft: "3px solid #a78bfa",
  },
});

function executionLineExtension(
  activeLine: number | null | undefined
) {
  if (!activeLine || activeLine < 1) {
    return [];
  }

  return EditorView.decorations.of((view) => {
    if (activeLine > view.state.doc.lines) {
      return Decoration.none;
    }

    const line = view.state.doc.line(activeLine);

    return Decoration.set([
      Decoration.line({
        class: "cv-execution-line",
      }).range(line.from),
    ]);
  });
}

const PythonCodeEditor = memo(function PythonCodeEditor({
  value,
  onChange,
  onSave,
  breakpoints = [],
  onToggleBreakpoint,
  activeLine = null,
  readOnly = false,
  focusLine = null,
}: PythonCodeEditorProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const lastEmittedValueRef = useRef<string | null>(null);

  const callbacksRef = useRef({
    onChange,
    onSave,
    onToggleBreakpoint,
    breakpoints,
  });

  const [initialConfiguration] = useState(() => ({
    value,
    activeLine,
    readOnly,
  }));

  const [executionCompartment] = useState(
    () => new Compartment()
  );

  const [gutterCompartment] = useState(
    () => new Compartment()
  );

  useEffect(() => {
    callbacksRef.current = {
      onChange,
      onSave,
      onToggleBreakpoint,
      breakpoints,
    };
  }, [onChange, onSave, onToggleBreakpoint, breakpoints]);

  useEffect(() => {
    const host = hostRef.current;

    if (!host) return;

    const createBreakpointGutter = () =>
      lineNumbers({
        formatNumber(lineNumber) {
          return callbacksRef.current.breakpoints.includes(lineNumber)
            ? `● ${lineNumber}`
            : String(lineNumber);
        },
        domEventHandlers: {
          mousedown(view, line, event) {
            if (!(event instanceof MouseEvent) || event.button !== 0) {
              return false;
            }

            const lineNumber = view.state.doc.lineAt(line.from).number;

            callbacksRef.current.onToggleBreakpoint?.(lineNumber);

            return true;
          },
        },
      });

    const state = EditorState.create({
      doc: initialConfiguration.value,
      extensions: [
        history(),
        python(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        indentUnit.of("    "),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        foldGutter(),
        search(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        EditorState.readOnly.of(initialConfiguration.readOnly),
        EditorView.editable.of(!initialConfiguration.readOnly),
        editorTheme,

        keymap.of([
          {
            key: "Mod-s",
            run() {
              callbacksRef.current.onSave?.();
              return true;
            },
          },
          {
            key: "Enter",
            run: insertNewlineAndIndent,
          },
          ...closeBracketsKeymap,
          ...completionKeymap,
          ...foldKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...defaultKeymap,
          indentWithTab,
        ]),

        gutterCompartment.of(createBreakpointGutter()),

        executionCompartment.of(
          executionLineExtension(initialConfiguration.activeLine)
        ),


        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            const nextValue = update.state.doc.toString();
            lastEmittedValueRef.current = nextValue;
            callbacksRef.current.onChange(nextValue);
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: host,
    });

    viewRef.current = view;

    return () => {
      viewRef.current = null;
      view.destroy();
    };
  }, [initialConfiguration, executionCompartment, gutterCompartment]);

  useEffect(() => {
    const view = viewRef.current;

    if (!view) return;

    // CodeMirror already owns the latest document after user edits. The
    // parent echoes that value back as a prop; skip a second full-document
    // serialization/comparison on every keystroke.
    if (lastEmittedValueRef.current === value) return;

    if (view.state.doc.toString() !== value) {
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: value,
        },
      });
    }
  }, [value]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: executionCompartment.reconfigure(
        executionLineExtension(activeLine)
      ),
    });
  }, [activeLine, executionCompartment]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !focusLine || !Number.isInteger(focusLine)) return;
    if (focusLine < 1 || focusLine > view.state.doc.lines) return;

    const target = view.state.doc.line(focusLine);
    view.dispatch({
      selection: { anchor: target.from },
      effects: EditorView.scrollIntoView(target.from, { y: "center" }),
    });
  }, [focusLine]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: gutterCompartment.reconfigure(
        lineNumbers({
          formatNumber(lineNumber) {
            return breakpoints.includes(lineNumber)
              ? `● ${lineNumber}`
              : String(lineNumber);
          },
          domEventHandlers: {
            mousedown(view, line, event) {
              if (!(event instanceof MouseEvent) || event.button !== 0) {
                return false;
              }

              const lineNumber = view.state.doc.lineAt(line.from).number;

              callbacksRef.current.onToggleBreakpoint?.(lineNumber);

              return true;
            },
          },
        })
      ),
    });
  }, [breakpoints, gutterCompartment]);

  return (
    <div
      ref={hostRef}
      className="cv-codemirror-host"
      aria-label="Python code editor"
    />
  );
});

export default PythonCodeEditor;
