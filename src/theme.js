import { EditorView } from "@codemirror/view";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags } from "@lezer/highlight";

// Dark theme matching Suno's UI
const sunoTheme = EditorView.theme(
  {
    "&": {
      backgroundColor: "transparent",
      color: "#e4e4e7",
      fontSize: "14px",
      fontFamily:
        'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
    },
    "&.cm-focused": {
      outline: "none",
    },
    ".cm-content": {
      caretColor: "#a78bfa",
      padding: "8px 0",
      minHeight: "auto",
    },
    ".cm-cursor, .cm-dropCursor": {
      borderLeftColor: "#a78bfa",
      borderLeftWidth: "2px",
    },
    ".cm-selectionBackground": {
      backgroundColor: "rgba(167, 139, 250, 0.25) !important",
    },
    "&.cm-focused .cm-selectionBackground": {
      backgroundColor: "rgba(167, 139, 250, 0.35) !important",
    },
    ".cm-activeLine": {
      backgroundColor: "rgba(255, 255, 255, 0.04)",
    },
    ".cm-gutters": {
      backgroundColor: "transparent",
      color: "#52525b",
      border: "none",
      paddingRight: "8px",
    },
    ".cm-activeLineGutter": {
      backgroundColor: "transparent",
      color: "#a1a1aa",
    },
    ".cm-lineNumbers .cm-gutterElement": {
      minWidth: "2em",
      textAlign: "right",
    },
    // No scrollbar — auto-resize handles overflow
    ".cm-scroller": {
      overflow: "visible",
      fontFamily: "inherit",
    },
  },
  { dark: true }
);

const sunoHighlightStyle = HighlightStyle.define([
  // Lyric tags like [Verse 1], [Chorus]
  { tag: tags.keyword, color: "#c084fc", fontWeight: "bold" },
]);

export const sunoThemeExtension = [
  sunoTheme,
  syntaxHighlighting(sunoHighlightStyle),
];
