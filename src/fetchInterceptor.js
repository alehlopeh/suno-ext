(function() {
  var playCountPattern = /\/api\/gen\/([a-f0-9-]{36})\/increment_play_count/;

  var originalFetch = window.fetch;
  window.fetch = async function() {
    var url = typeof arguments[0] === 'string' ? arguments[0] : (arguments[0] && arguments[0].url) || '';
    var response = await originalFetch.apply(this, arguments);
    try {
      // Detect increment_play_count calls
      var playMatch = url.match(playCountPattern);
      if (playMatch && response.ok) {
        window.postMessage({ type: 'SUNO_EXT_PLAY_INCREMENT', clipId: playMatch[1] }, '*');
        return response;
      }
      var clone = response.clone();
      var ct = clone.headers.get('content-type') || '';
      if (ct.includes('application/json')) {
        clone.json().then(function(data) {
          extractTracks(data);
        }).catch(function() {});
      }
    } catch(e) {}
    return response;
  };

  function extractTracks(obj) {
    if (!obj || typeof obj !== 'object') return;
    var candidates = Array.isArray(obj) ? obj.slice() : [];
    if (obj.clips && Array.isArray(obj.clips)) candidates.push.apply(candidates, obj.clips);
    if (obj.playlist_clips && Array.isArray(obj.playlist_clips)) {
      for (var i = 0; i < obj.playlist_clips.length; i++) {
        if (obj.playlist_clips[i].clip) candidates.push(obj.playlist_clips[i].clip);
      }
    }
    if (obj.results && Array.isArray(obj.results)) candidates.push.apply(candidates, obj.results);
    if (obj.songs && Array.isArray(obj.songs)) candidates.push.apply(candidates, obj.songs);
    if (obj.data) {
      if (Array.isArray(obj.data)) candidates.push.apply(candidates, obj.data);
      else if (obj.data.clips && Array.isArray(obj.data.clips)) candidates.push.apply(candidates, obj.data.clips);
    }
    if (obj.id && (obj.play_count !== undefined || obj.created_at)) {
      candidates.push(obj);
    }

    var tracks = [];
    for (var j = 0; j < candidates.length; j++) {
      var item = candidates[j];
      if (item && item.id && typeof item.id === 'string' && (item.play_count !== undefined || item.created_at)) {
        tracks.push({
          id: item.id,
          play_count: item.play_count,
          created_at: item.created_at,
          title: item.title,
        });
      }
    }
    if (tracks.length > 0) {
      window.postMessage({ type: 'SUNO_EXT_TRACKS', tracks: tracks }, '*');
    }
  }

  // Deep-walk an object tree to find clip-like objects (for __NEXT_DATA__ etc.)
  function deepExtract(obj, depth) {
    if (!obj || typeof obj !== 'object' || depth > 8) return;
    // Check if this object itself is a clip
    if (obj.id && typeof obj.id === 'string' && (obj.play_count !== undefined || obj.created_at)) {
      extractTracks(obj);
    }
    // Check known container shapes
    if (obj.clips || obj.playlist_clips || obj.results || obj.songs) {
      extractTracks(obj);
    }
    // Recurse into values
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      var val = obj[keys[i]];
      if (val && typeof val === 'object') {
        deepExtract(val, depth + 1);
      }
    }
  }

  // Extract from __NEXT_DATA__ (SSR data embedded in page HTML)
  function extractFromNextData() {
    try {
      if (window.__NEXT_DATA__ && window.__NEXT_DATA__.props) {
        deepExtract(window.__NEXT_DATA__.props, 0);
      }
    } catch(e) {}
  }

  // Try extracting from __NEXT_DATA__ once DOM is ready
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(extractFromNextData, 0);
  } else {
    document.addEventListener('DOMContentLoaded', extractFromNextData);
  }
  // Also retry after a delay in case __NEXT_DATA__ is populated late
  setTimeout(extractFromNextData, 1000);
  setTimeout(extractFromNextData, 3000);
})();
