import { useEffectEvent, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { basicSetup } from "codemirror";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { search } from "@codemirror/search";
import type { SearchQuery } from "@codemirror/search";
import { Compartment, EditorState, Transaction } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { EditorView, keymap } from "@codemirror/view";
import { createProjectSearchPanel } from "./project-code-search";

const languages = { css, html, js: javascript, json };
const disabledEditing = (editable: boolean) => [EditorState.readOnly.of(!editable), EditorView.editable.of(editable)];
const theme = EditorView.theme({
  "&": { height: "100%", backgroundColor: "var(--inset)", color: "var(--text)", fontSize: "13px" },
  "&.cm-focused": { outline: "none" },
  ".cm-content, .cm-gutter": { fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, monospace', lineHeight: "1.65" },
  ".cm-content": { padding: "12px 0" },
  ".cm-line": { padding: "0 14px" },
  ".cm-gutters, .cm-panels": { backgroundColor: "var(--surface)", color: "var(--muted)", borderColor: "var(--line)" },
  ".cm-activeLine, .cm-activeLineGutter": { backgroundColor: "color-mix(in srgb, var(--selected) 45%, transparent)" },
  ".cm-cursor": { borderLeftColor: "var(--text)" },
  ".cm-panel input": { backgroundColor: "var(--inset)", color: "var(--text)" },
});

type Props = {
  path: string;
  code: string;
  editable: boolean;
  light: boolean;
  editor: RefObject<EditorView | null>;
  onChange: (next: string) => void;
  onSave: () => void;
  onReplaceInFiles: (query: SearchQuery, view: EditorView) => string | undefined;
  onEnableEditing?: () => void;
};

export default function ProjectCodeEditor({ path, code, editable, light, editor, onChange, onSave, onReplaceInFiles, onEnableEditing }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const editMode = useRef(new Compartment());
  const appearance = useRef(new Compartment());
  const changes = useEffectEvent(onChange);
  const save = useEffectEvent(onSave);
  const replaceInFiles = useEffectEvent(onReplaceInFiles);
  const enableEditing = useEffectEvent(() => onEnableEditing?.());
  const initial = useEffectEvent(() => ({ code, editable, light, canEnableEditing: Boolean(onEnableEditing) }));

  useLayoutEffect(() => {
    if (!host.current) return;
    const starting = initial();
    const extension = path.split(".").at(-1)?.toLowerCase() as keyof typeof languages | undefined;
    const view = new EditorView({
      doc: starting.code,
      parent: host.current,
      extensions: [
        search({
          top: true,
          literal: true,
          createPanel: (view) => createProjectSearchPanel(view, {
            replaceInFiles,
            enableEditing: starting.canEnableEditing ? enableEditing : undefined,
          }),
        }),
        basicSetup,
        extension ? languages[extension]?.() ?? [] : [],
        appearance.current.of(starting.light ? [] : oneDark),
        theme,
        editMode.current.of(disabledEditing(starting.editable)),
        EditorView.contentAttributes.of({ "aria-label": `Code for ${path}`, tabindex: "0" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !update.transactions.some((transaction) => transaction.isUserEvent("load.file"))) changes(update.state.doc.toString());
        }),
        keymap.of([{ key: "Mod-s", run: () => { save(); return true; } }]),
      ],
    });
    editor.current = view;
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, [path, editor]);

  useLayoutEffect(() => {
    editor.current?.dispatch({ effects: appearance.current.reconfigure(light ? [] : oneDark) });
  }, [editor, light]);

  useLayoutEffect(() => {
    editor.current?.dispatch({ effects: editMode.current.reconfigure(disabledEditing(editable)) });
  }, [editor, editable]);

  useLayoutEffect(() => {
    const view = editor.current;
    if (view && view.state.doc.toString() !== code) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: code },
        annotations: [Transaction.userEvent.of("load.file"), Transaction.addToHistory.of(false)],
      });
    }
  }, [editor, code]);

  return <div className="project-code-editor" ref={host} />;
}
