const STORAGE_PREFIX = "suno-lyrics-editor";
const MAX_VERSIONS = 50;

function getKey(storageKey) {
  return `${STORAGE_PREFIX}:${storageKey}`;
}

function load(storageKey) {
  try {
    const raw = localStorage.getItem(getKey(storageKey));
    return raw ? JSON.parse(raw) : { current: "", versions: [] };
  } catch {
    return { current: "", versions: [] };
  }
}

function save(storageKey, data) {
  try {
    localStorage.setItem(getKey(storageKey), JSON.stringify(data));
  } catch {
    data.versions = data.versions.slice(-10);
    try {
      localStorage.setItem(getKey(storageKey), JSON.stringify(data));
    } catch {
      // give up
    }
  }
}

export function saveVersion(storageKey, text) {
  if (!text.trim()) return;
  const data = load(storageKey);
  data.current = text;

  const last = data.versions[data.versions.length - 1];
  if (last && last.text === text) return;

  data.versions.push({ text, timestamp: Date.now() });
  if (data.versions.length > MAX_VERSIONS) {
    data.versions = data.versions.slice(-MAX_VERSIONS);
  }
  save(storageKey, data);
}

export function saveDraft(storageKey, text) {
  const data = load(storageKey);
  data.current = text;
  save(storageKey, data);
}

export function loadDraft(storageKey) {
  return load(storageKey).current;
}

export function getVersions(storageKey) {
  return load(storageKey).versions.slice().reverse();
}

export function getVersion(storageKey, index) {
  const versions = getVersions(storageKey);
  return versions[index]?.text ?? "";
}

export function clearVersions(storageKey) {
  save(storageKey, { current: "", versions: [] });
}
