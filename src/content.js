import { createEditor } from "./editor.js";
import { saveDraft, saveVersion, loadDraft } from "./storage.js";

const EDITOR_ATTR = "data-suno-cm-injected";

const activeViews = new Map(); // storageKey -> EditorView
const versionTimers = {};
let advancedOptionsExpanded = false;

/** Walk up from textarea to find its label text (e.g. "Lyrics", "Styles"). */
function getTextareaLabel(textarea) {
  let node = textarea.parentElement;
  for (let depth = 0; node && depth < 5; depth++) {
    const prev = node.previousElementSibling;
    if (prev) {
      const text = prev.textContent?.trim();
      if (text) return text;
    }
    node = node.parentElement;
  }
  return "";
}

/** Find all targetable textareas on the create page. */
function findTargetTextareas() {
  const textareas = document.querySelectorAll("textarea");
  const results = [];
  for (const ta of textareas) {
    if (ta.hasAttribute(EDITOR_ATTR)) continue;
    const label = getTextareaLabel(ta);
    const ph = ta.placeholder.toLowerCase();

    if (label === "Lyrics" || ph.includes("lyrics")) {
      results.push({ textarea: ta, storageKey: "lyrics" });
    } else if (label === "Styles" || ph.includes("sound you want")) {
      // Avoid duplicating if we already found a styles editor
      if (!results.some((r) => r.storageKey === "styles")) {
        results.push({ textarea: ta, storageKey: "styles" });
      }
    }
  }
  return results;
}

function setNativeValue(el, value) {
  const proto = el instanceof HTMLTextAreaElement
    ? HTMLTextAreaElement.prototype
    : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  if (nativeSetter) {
    nativeSetter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

// Simple localStorage sync for plain <input> fields (no CodeMirror)
const SYNC_INPUT_ATTR = "data-suno-input-synced";
const syncedInputs = new Set();

function syncInput(input, storageKey) {
  if (input.hasAttribute(SYNC_INPUT_ATTR)) return;
  input.setAttribute(SYNC_INPUT_ATTR, "true");
  syncedInputs.add(storageKey);

  // Restore from localStorage
  const saved = loadDraft(storageKey);
  if (saved && !input.value) {
    setNativeValue(input, saved);
  }

  // Save on input
  input.addEventListener("input", () => {
    saveDraft(storageKey, input.value);
  });

  // Poll for external changes (React setting value directly)
  let lastSaved = input.value;
  const poll = setInterval(() => {
    if (!document.contains(input)) {
      clearInterval(poll);
      syncedInputs.delete(storageKey);
      return;
    }
    if (input.value !== lastSaved) {
      lastSaved = input.value;
      saveDraft(storageKey, input.value);
    }
  }, 500);
}

function findAndSyncInputs() {
  const inputs = document.querySelectorAll("input");
  for (const input of inputs) {
    if (input.hasAttribute(SYNC_INPUT_ATTR)) continue;
    const ph = input.placeholder?.toLowerCase() || "";
    if (ph.includes("exclude")) {
      syncInput(input, "exclude-styles");
    }
  }
}

function scheduleSaveVersion(storageKey, text) {
  clearTimeout(versionTimers[storageKey]);
  versionTimers[storageKey] = setTimeout(() => {
    saveVersion(storageKey, text);
  }, 3000);
}

function injectEditor(textarea, storageKey) {
  if (textarea.hasAttribute(EDITOR_ATTR)) return;
  textarea.setAttribute(EDITOR_ATTR, "true");

  const wrapper = document.createElement("div");
  wrapper.className = "suno-cm-wrapper";

  textarea.style.position = "absolute";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  textarea.style.height = "0";
  textarea.style.overflow = "hidden";
  textarea.style.padding = "0";
  textarea.style.margin = "0";
  textarea.style.border = "none";

  textarea.parentElement.insertBefore(wrapper, textarea);

  const initialValue = textarea.value || loadDraft(storageKey);

  let syncing = false;

  const view = createEditor(wrapper, initialValue, (newValue) => {
    if (syncing) return;
    syncing = true;
    setNativeValue(textarea, newValue);
    saveDraft(storageKey, newValue);
    scheduleSaveVersion(storageKey, newValue);
    syncing = false;
  });

  activeViews.set(storageKey, view);

  if (!textarea.value && initialValue) {
    setNativeValue(textarea, initialValue);
  }

  const textareaObserver = new MutationObserver(() => {
    if (syncing) return;
    const taValue = textarea.value;
    const cmValue = view.state.doc.toString();
    if (taValue !== cmValue) {
      syncing = true;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: taValue },
      });
      syncing = false;
    }
  });
  textareaObserver.observe(textarea, {
    attributes: true,
    attributeFilter: ["value"],
  });

  const pollInterval = setInterval(() => {
    if (!document.contains(textarea)) {
      clearInterval(pollInterval);
      textareaObserver.disconnect();
      activeViews.delete(storageKey);
      return;
    }
    if (syncing) return;
    const taValue = textarea.value;
    const cmValue = view.state.doc.toString();
    if (taValue !== cmValue) {
      syncing = true;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: taValue },
      });
      syncing = false;
    }
  }, 500);
}

/** Auto-expand the "Advanced Options" section if collapsed. */
function expandAdvancedOptions() {
  if (advancedOptionsExpanded) return;
  const candidates = document.querySelectorAll('button, [role="button"]');
  for (const btn of candidates) {
    if (btn.textContent.includes("Advanced Options")) {
      advancedOptionsExpanded = true;
      btn.click();
      return;
    }
  }
}

function tryInject() {
  const targets = findTargetTextareas();
  for (const { textarea, storageKey } of targets) {
    injectEditor(textarea, storageKey);
  }
  // Expand advanced options first, then sync inputs after DOM updates
  expandAdvancedOptions();
  findAndSyncInputs();
}

window.addEventListener("beforeunload", (e) => {
  e.preventDefault();
});

tryInject();

const observer = new MutationObserver(() => {
  for (const [key, view] of activeViews) {
    if (!document.contains(view.dom)) {
      activeViews.delete(key);
    }
  }
  // Always try — we need to catch editors, inputs (exclude styles), and advanced options
  tryInject();
});

observer.observe(document.body, {
  childList: true,
  subtree: true,
});

setTimeout(tryInject, 1000);
setTimeout(tryInject, 3000);
setTimeout(tryInject, 5000);
