import { StreamLanguage } from "@codemirror/language";

// Custom language for Suno lyric tags like [Verse 1], [Chorus], [Bridge], etc.
const lyricLanguage = StreamLanguage.define({
  token(stream) {
    // Match lyric section tags: [Verse], [Chorus 2], [Pre-Chorus], [Instrumental Break], etc.
    if (stream.match(/^\[[\w\s\-]+\]/)) {
      return "keyword";
    }
    // Match incomplete opening bracket for in-progress tags
    if (stream.match(/^\[[\w\s\-]*$/)) {
      return "keyword";
    }
    stream.next();
    return null;
  },
});

export { lyricLanguage };
