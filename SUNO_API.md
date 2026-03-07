# Suno API Reference

## Base URL
`https://studio-api.prod.suno.com`

## Auth
- **Clerk-based JWT** — stored in `__session` cookie (RS256 signed, ~1115 chars)
- No explicit `Authorization` header — auth is cookie-based, so all `studio-api.prod.suno.com` requests are authenticated via the session cookie automatically
- Auth provider: `auth.suno.com` (Clerk)

## Song Generation Flow

1. **Pre-flight**: `GET /api/c/check` → `{"required": true}` — determines if hCaptcha is needed
2. **Generate**: `GET /api/generate/v2-web/` — triggers generation (form data sent via query params or SPA-internal state)
3. **Response** returns a batch object:
   ```json
   {
     "id": "uuid",
     "status": "running",
     "batch_size": 2,
     "major_model_version": "v4.5-all",
     "metadata": {
       "tags": "synthwave, dreamy, electronic",
       "prompt": "[Verse 1]\nHello world...",
       "type": "gen",
       "stream": true,
       "make_instrumental": false,
       "can_remix": true,
       "is_remix": false,
       "priority": 0
     },
     "clips": [
       {
         "id": "uuid",
         "status": "submitted",
         "model_name": "chirp-auk",
         "major_model_version": "v4.5-all",
         "metadata": {
           "tags": "synthwave, dreamy, electronic",
           "prompt": "[Verse 1]\n...",
           "type": "gen",
           "stream": true,
           "make_instrumental": false
         },
         "audio_url": "",
         "video_url": "",
         "batch_index": 0,
         "entity_type": "song_schema",
         "is_public": false,
         "created_at": "2026-03-05T00:05:57.344Z"
       }
     ]
   }
   ```
4. **Polling**: `GET /api/feed/v3` — polls for clip status updates, returns `{clips: [...], has_more}`
5. **Clip status lifecycle**: `submitted` → `queued` → `streaming` → `complete`
6. Free tier generates **4 clips per request**: 2x v4.5-all (full length) + 2x v5 (60s preview)

## Model Names

| Model Version | Internal Name | Notes |
|---|---|---|
| v4.5-all | `chirp-auk` | Free tier default, full-length songs |
| v5 | `chirp-crow` | Preview only on free tier (60s), full on paid |

## Key Endpoints

### Generation
| Endpoint | Method | Purpose |
|---|---|---|
| `/api/generate/v2-web/` | GET | Trigger song generation |
| `/api/generate/concurrent-status` | GET | `{running_jobs, max_concurrent}` |
| `/api/feed/v3` | POST | Poll clip status / workspace feed |

### User & Session
| Endpoint | Method | Purpose |
|---|---|---|
| `/api/session/` | GET | Current session info |
| `/api/user/user_config/` | POST | User preferences |
| `/api/user/get_user_session_id/` | GET | Session ID |
| `/api/user/tos_acceptance` | GET | Terms of service status |
| `/api/profiles/{handle}/info` | GET | Profile info |
| `/api/profiles/pinned-clips` | GET | Pinned clips on profile |

### Billing & Credits
| Endpoint | Method | Purpose |
|---|---|---|
| `/api/billing/info/` | GET | Credits, plan, limits, available models |
| `/api/billing/conversion-tracking` | GET | User stats (credits used, in-flight) |
| `/api/billing/usage-plan-descriptions/` | GET | Plan descriptions |
| `/api/billing/usage-plan-web-table-comparison/` | GET | Plan comparison table |
| `/api/billing/usage-plan-faq/` | GET | Plan FAQ |
| `/api/billing/eligible-discounts` | GET | Available discounts |

### Prompts & Tags
| Endpoint | Method | Purpose |
|---|---|---|
| `/api/prompts/` | GET | Saved lyrics/tags prompts |
| `/api/prompts/?page=0&per_page=100&filter_prompt_type=lyrics` | GET | Saved lyrics |
| `/api/prompts/?page=0&per_page=100&filter_prompt_type=tags` | GET | Saved style tags |
| `/api/prompts/suggestions` | GET | Prompt suggestions |
| `/api/tags/recommend` | POST | Style tag recommendations |

### Workspaces & Projects
| Endpoint | Method | Purpose |
|---|---|---|
| `/api/project/me` | GET | User workspaces (supports `?page=1&sort=created_at&show_trashed=false`) |
| `/api/project/default` | GET | Default workspace |
| `/api/project/default/pinned-clips` | GET | Pinned clips in default workspace |

### Misc
| Endpoint | Method | Purpose |
|---|---|---|
| `/api/c/check` | GET | Captcha requirement check |
| `/api/challenge/progress` | GET | Onboarding challenges & progress |
| `/api/contests/` | GET | Active contests |
| `/api/notification/v2` | GET | Notifications |
| `/api/notification/v2/badge-count` | GET | Unread notification count |
| `/api/statsig/experiment/` | POST | Feature flags / experiments |
| `/api/statsig/experiment/forked-onboarding` | GET | Specific experiment flag |
| `/api/music_player/playbar_state` | POST | Playbar state sync |
| `/api/video_gen/pending_batches` | POST | Video generation batches |
| `/api/cms` | GET | CMS content (via `suno.com/api/cms`) |

## Anti-Bot Protection

- **Cloudflare Turnstile** on page load
- **hCaptcha** required before generation (`/api/c/check` → `{"required": true}`)
- Captcha token format: `P1_eyJ0eXA...` (JWT)

## Other Services

| Service | Domain | Purpose |
|---|---|---|
| Auth | `auth.suno.com` | Clerk authentication |
| Status | `statusz.suno.ai` | Service health check |
| Analytics | `m-stratovibe.prod.suno.com` | Event tracking |
| Feature flags | `s.prod.suno.com` | Statsig SDK |
| CDN | `cdn1.suno.ai` | Avatar images, assets |
