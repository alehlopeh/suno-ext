const TRACK_ATTR = "data-suno-ext-track-info";
const trackMetadata = new Map();

function formatDate(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  const now = new Date();
  const diffMs = now - d;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) {
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    if (diffHours === 0) {
      const diffMins = Math.floor(diffMs / (1000 * 60));
      return `${diffMins}m ago`;
    }
    return `${diffHours}h ago`;
  }
  if (diffDays < 30) return `${diffDays}d ago`;
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `${months}mo ago`;
  }
  const years = Math.floor(diffDays / 365);
  return `${years}y ago`;
}

function formatPlays(count) {
  if (count == null) return "";
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
}

function createBadge(track) {
  const badge = document.createElement("div");
  badge.className = "suno-ext-track-badge";

  const parts = [];
  if (track.play_count != null) {
    parts.push(`<span class="suno-ext-plays">\u25B6 ${formatPlays(track.play_count)}</span>`);
  }
  if (track.created_at) {
    parts.push(`<span class="suno-ext-date">${formatDate(track.created_at)}</span>`);
  }
  badge.innerHTML = parts.join('<span class="suno-ext-sep">\u00B7</span>');
  return badge;
}

/**
 * Find clip-row elements and inject metadata badges next to the title.
 */
function annotateTrackElements() {
  const songLinkPattern = /\/song\/([a-f0-9-]{36})/;

  const rows = document.querySelectorAll('[data-testid="clip-row"]');
  for (const row of rows) {
    if (row.hasAttribute(TRACK_ATTR)) continue;

    const link = row.querySelector('a[href*="/song/"]');
    if (!link) continue;

    const match = link.href.match(songLinkPattern);
    if (!match) continue;

    const trackId = match[1];
    const meta = trackMetadata.get(trackId);
    if (!meta) continue;

    row.setAttribute(TRACK_ATTR, trackId);

    const badge = createBadge(meta);
    const titleWrapper = link.closest('[class*="clip-title"]') || link.parentElement;
    if (titleWrapper && titleWrapper.parentElement) {
      titleWrapper.parentElement.insertBefore(badge, titleWrapper.nextSibling);
    } else {
      link.parentElement.appendChild(badge);
    }
  }
}

/**
 * Set up the message listener and DOM observer for track annotation.
 * The fetch interceptor runs in MAIN world via manifest; this listens
 * for its postMessage events in the content script world.
 */
function updateBadge(trackId) {
  const row = document.querySelector(`[${TRACK_ATTR}="${trackId}"]`);
  if (!row) return;
  const meta = trackMetadata.get(trackId);
  if (!meta) return;
  const existing = row.querySelector(".suno-ext-track-badge");
  if (existing) {
    const newBadge = createBadge(meta);
    existing.replaceWith(newBadge);
  }
}

export function initTrackInfo() {
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;

    if (event.data?.type === "SUNO_EXT_PLAY_INCREMENT") {
      const meta = trackMetadata.get(event.data.clipId);
      if (meta && meta.play_count != null) {
        meta.play_count++;
        updateBadge(event.data.clipId);
      }
      return;
    }

    if (event.data?.type !== "SUNO_EXT_TRACKS") return;

    for (const track of event.data.tracks) {
      trackMetadata.set(track.id, track);
    }
    annotateTrackElements();
  });

  const observer = new MutationObserver(() => {
    annotateTrackElements();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  annotateTrackElements();
}
