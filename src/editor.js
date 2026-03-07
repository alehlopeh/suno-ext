import { EditorState } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, dropCursor, rectangularSelection, crosshairCursor } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { searchKeymap, highlightSelectionMatches, selectNextOccurrence } from "@codemirror/search";
import { bracketMatching } from "@codemirror/language";

import { lyricLanguage } from "./syntax.js";
import { sunoThemeExtension } from "./theme.js";

// Delete entire line: Cmd+Shift+K
const deleteLine = ({ state, dispatch }) => {
  const ranges = state.selection.ranges;
  const changes = [];
  for (const range of ranges) {
    const line = state.doc.lineAt(range.head);
    const from = line.from;
    const to = Math.min(line.to + 1, state.doc.length); // include newline
    changes.push({ from, to });
  }
  dispatch(state.update({ changes }));
  return true;
};

// Select entire line: Cmd+L
const selectLine = ({ state, dispatch }) => {
  const ranges = state.selection.ranges;
  const newRanges = ranges.map((range) => {
    const lineStart = state.doc.lineAt(range.from);
    const lineEnd = state.doc.lineAt(range.to);
    return EditorState.range(lineStart.from, Math.min(lineEnd.to + 1, state.doc.length));
  });
  dispatch(state.update({ selection: EditorState.create({ doc: state.doc }).selection.map(() => newRanges[0]) }));
  return true;
};

// Toggle line comment with //
const toggleComment = ({ state, dispatch }) => {
  const changes = [];
  const lines = new Set();
  for (const range of state.selection.ranges) {
    const startLine = state.doc.lineAt(range.from).number;
    const endLine = state.doc.lineAt(range.to).number;
    for (let i = startLine; i <= endLine; i++) lines.add(i);
  }
  const lineNums = [...lines];
  const allCommented = lineNums.every((n) => {
    const line = state.doc.line(n);
    return line.text.trimStart().startsWith("//");
  });

  for (const n of lineNums) {
    const line = state.doc.line(n);
    if (allCommented) {
      const idx = line.text.indexOf("//");
      const removeSpace = line.text[idx + 2] === " " ? 1 : 0;
      changes.push({ from: line.from + idx, to: line.from + idx + 2 + removeSpace });
    } else {
      changes.push({ from: line.from, insert: "// " });
    }
  }
  dispatch(state.update({ changes }));
  return true;
};

const customKeymap = [
  { key: "Mod-d", run: selectNextOccurrence },
  { key: "Mod-Shift-k", run: deleteLine },
  { key: "Mod-/", run: toggleComment },
];

// Auto-resize: update editor height to fit content
const autoResize = EditorView.updateListener.of((update) => {
  if (update.docChanged || update.geometryChanged) {
    const dom = update.view.dom;
    // Reset height to auto so it measures naturally
    dom.style.height = "auto";
    const scrollHeight = update.view.contentDOM.scrollHeight;
    const gutterPadding = 16; // top + bottom padding
    dom.style.height = Math.max(scrollHeight + gutterPadding, 80) + "px";
  }
});

export function createEditor(parent, initialDoc, onChange) {
  const state = EditorState.create({
    doc: initialDoc,
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      history(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      bracketMatching(),
      closeBrackets(),
      rectangularSelection(),
      crosshairCursor(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      EditorView.lineWrapping,
      lyricLanguage,
      sunoThemeExtension,
      autoResize,
      keymap.of([
        ...customKeymap,
        ...closeBracketsKeymap,
        ...searchKeymap,
        ...historyKeymap,
        indentWithTab,
        ...defaultKeymap,
      ]),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && onChange) {
          onChange(update.state.doc.toString());
        }
      }),
    ],
  });

  const view = new EditorView({ state, parent });

  // Trigger initial resize
  requestAnimationFrame(() => {
    view.dom.style.height = "auto";
    const h = view.contentDOM.scrollHeight + 16;
    view.dom.style.height = Math.max(h, 80) + "px";
  });

  return view;
}
