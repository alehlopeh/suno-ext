import { createEditor } from "./editor.js";
import { saveDraft, saveVersion, loadDraft } from "./storage.js";
import { initTrackInfo } from "./trackInfo.js";

const EDITOR_ATTR = "data-suno-cm-injected";
const INPUT_ATTR = "data-suno-ext-persisted";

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

/** Find all targetable textareas and inputs on the create page. */
function findTargetInputs() {
  const results = [];

  for (const ta of document.querySelectorAll("textarea")) {
    if (ta.hasAttribute(EDITOR_ATTR)) continue;
    const label = getTextareaLabel(ta);
    const ph = ta.placeholder.toLowerCase();

    if (label === "Lyrics" || ph.includes("lyrics")) {
      results.push({ element: ta, storageKey: "lyrics" });
    } else if (label === "Styles" || ph.includes("sound you want")) {
      if (!results.some((r) => r.storageKey === "styles")) {
        results.push({ element: ta, storageKey: "styles" });
      }
    }
  }

  for (const input of document.querySelectorAll("input")) {
    if (input.hasAttribute(EDITOR_ATTR)) continue;
    const ph = input.placeholder?.toLowerCase() || "";
    if (ph.includes("exclude")) {
      results.push({ element: input, storageKey: "exclude-styles" });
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


function scheduleSaveVersion(storageKey, text) {
  clearTimeout(versionTimers[storageKey]);
  versionTimers[storageKey] = setTimeout(() => {
    saveVersion(storageKey, text);
  }, 3000);
}

function injectEditor(element, storageKey) {
  if (element.hasAttribute(EDITOR_ATTR)) return;
  element.setAttribute(EDITOR_ATTR, "true");

  const wrapper = document.createElement("div");
  wrapper.className = "suno-cm-wrapper";

  element.style.position = "absolute";
  element.style.opacity = "0";
  element.style.pointerEvents = "none";
  element.style.height = "0";
  element.style.overflow = "hidden";
  element.style.padding = "0";
  element.style.margin = "0";
  element.style.border = "none";

  element.parentElement.insertBefore(wrapper, element);

  // Remove maxLength so the browser doesn't silently truncate
  element.removeAttribute("maxlength");

  const initialValue = loadDraft(storageKey) || element.value;

  let syncing = false;
  let lastPushedToElement = initialValue;

  const view = createEditor(wrapper, initialValue, (newValue) => {
    if (syncing) return;
    syncing = true;
    lastPushedToElement = newValue;
    setNativeValue(element, newValue);
    saveDraft(storageKey, newValue);
    scheduleSaveVersion(storageKey, newValue);
    syncing = false;
  });

  activeViews.set(storageKey, view);

  if (initialValue) {
    setNativeValue(element, initialValue);
  }

  const attrObserver = new MutationObserver(() => {
    if (syncing) return;
    const elValue = element.value;
    const cmValue = view.state.doc.toString();
    if (elValue !== cmValue && elValue !== lastPushedToElement) {
      syncing = true;
      lastPushedToElement = elValue;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: elValue },
      });
      syncing = false;
    }
  });
  attrObserver.observe(element, {
    attributes: true,
    attributeFilter: ["value"],
  });

  const pollInterval = setInterval(() => {
    if (!document.contains(element)) {
      clearInterval(pollInterval);
      attrObserver.disconnect();
      activeViews.delete(storageKey);
      return;
    }
    if (syncing) return;
    const elValue = element.value;
    const cmValue = view.state.doc.toString();
    if (elValue !== cmValue && elValue !== lastPushedToElement) {
      syncing = true;
      lastPushedToElement = elValue;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: elValue },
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

let moreOptionsExpanded = false;
function expandMoreOptions() {
  if (moreOptionsExpanded) return;
  const candidates = document.querySelectorAll('[role="button"]');
  for (const btn of candidates) {
    if (btn.textContent.includes("More Options") && btn.getAttribute("aria-expanded") !== "true") {
      moreOptionsExpanded = true;
      btn.click();
      return;
    }
  }
  // Already expanded
  if (document.querySelector('[role="slider"][aria-label="Style Influence"]')) {
    moreOptionsExpanded = true;
  }
}

let maleClicked = false;
/** Auto-click the "Male" voice button. */
function clickMaleButton() {
  if (maleClicked) return;
  for (const btn of document.querySelectorAll("button")) {
    const span = btn.querySelector("span");
    if (span && span.textContent.trim() === "Male") {
      maleClicked = true;
      btn.click();
      return;
    }
  }
}

/** Persist a plain input (no CodeMirror) — save on change, restore on load. */
function persistInput(input, storageKey) {
  if (input.hasAttribute(INPUT_ATTR)) return;
  input.setAttribute(INPUT_ATTR, "true");

  const saved = loadDraft(storageKey);
  if (saved) {
    setNativeValue(input, saved);
  }

  input.addEventListener("input", () => {
    saveDraft(storageKey, input.value);
  });

  // Poll for external changes (React overwriting the value)
  setInterval(() => {
    const current = loadDraft(storageKey);
    if (input.value && input.value !== current) {
      saveDraft(storageKey, input.value);
    }
  }, 1000);
}

/** Find and persist the song title input. */
function persistTitle() {
  for (const input of document.querySelectorAll("input")) {
    if (input.hasAttribute(INPUT_ATTR)) continue;
    const ph = input.placeholder?.toLowerCase() || "";
    // Suno title input has placeholder like "enter a title" or "title"
    if (ph.includes("title")) {
      persistInput(input, "title");
      return;
    }
  }
  // Also check by aria-label or nearby label
  for (const input of document.querySelectorAll('input[aria-label*="itle" i]')) {
    if (input.hasAttribute(INPUT_ATTR)) continue;
    persistInput(input, "title");
    return;
  }
}

let styleInfluenceSet = false;
function setStyleInfluence() {
  if (styleInfluenceSet) return;
  const slider = document.querySelector('[role="slider"][aria-label="Style Influence"]');
  if (!slider) return;
  if (Number(slider.getAttribute("aria-valuenow")) === 100) {
    styleInfluenceSet = true;
    return;
  }
  const rect = slider.getBoundingClientRect();
  // Slider not yet laid out (still hidden / zero size)
  if (rect.width === 0) return;
  styleInfluenceSet = true;
  const x = rect.left + rect.width; // 100% position
  const y = rect.top + rect.height / 2;
  const opts = { bubbles: true, clientX: x, clientY: y };
  slider.dispatchEvent(new PointerEvent("pointerdown", opts));
  slider.dispatchEvent(new PointerEvent("pointermove", opts));
  slider.dispatchEvent(new PointerEvent("pointerup", opts));
}

function tryInject() {
  expandAdvancedOptions();
  expandMoreOptions();
  clickMaleButton();
  setStyleInfluence();
  persistTitle();
  const targets = findTargetInputs();
  for (const { element, storageKey } of targets) {
    injectEditor(element, storageKey);
  }
}

window.addEventListener("beforeunload", (e) => {
  e.preventDefault();
});

// Wait for body to exist before DOM work
function onBodyReady() {
  tryInject();
  initTrackInfo();

  const observer = new MutationObserver(() => {
    for (const [key, view] of activeViews) {
      if (!document.contains(view.dom)) {
        activeViews.delete(key);
      }
    }
    tryInject();
  });

  observer.observe(document.body, { childList: true, subtree: true });

  setTimeout(tryInject, 1000);
  setTimeout(tryInject, 3000);
  setTimeout(tryInject, 5000);
}

if (document.body) {
  onBodyReady();
} else {
  document.addEventListener("DOMContentLoaded", onBodyReady);
}
