# avatars.frc.sh

A small public API for FRC team avatars published by [The Blue Alliance](https://www.thebluealliance.com/). Avatars are fetched on demand, persisted in Cloudflare R2, and served through Cloudflare Workers Cache.

## API

```http
GET https://avatars.frc.sh/teams/581.png
```

The endpoint returns the team's current avatar, checking the current FRC year and then the previous year. It does not search further back and returns `404` when neither season has an avatar.

Request a specific FRC season by adding the year:

```http
GET https://avatars.frc.sh/teams/2024/581.png
```

The historical endpoint checks only the requested season. Years from 1992 through the current year are accepted.

Successful responses include an `X-Avatar-Year` header with the source year. See [Cache behavior](#cache-behavior) for refresh and negative-cache timing.

Avatar payloads are validated with Cloudflare Images. Supported non-PNG images are converted to PNG before being stored in R2, and an unusable current-year image falls back to the previous year.

The OpenAPI 3.1.0 document is available at [`/openapi.json`](https://avatars.frc.sh/openapi.json).

## Development

Requires Node.js 24 and pnpm 12.

```sh
pnpm install
cp .dev.vars.example .dev.vars
pnpm dev
```

Set `TBA_AUTH_KEY` in `.dev.vars` to a [The Blue Alliance API key](https://www.thebluealliance.com/account).

Run the complete local check with:

```sh
pnpm check
```

## Deploying

Create the production R2 bucket once:

```sh
pnpm exec cf r2 buckets create --name frc-avatars
```

Configure the production secret:

```sh
pnpm exec cf workers secrets update TBA_AUTH_KEY --worker avatars-frc-sh --type secret_text --text "$TBA_AUTH_KEY"
```

Then deploy the Worker and its `avatars.frc.sh` custom domain:

```sh
pnpm deploy
```

The custom domain must not already have a conflicting DNS record. `cf deploy` creates the required DNS record and certificate during deployment.

## Cache behavior

| Cached result     | Example R2 key         | Browser TTL | Cloudflare TTL / TBA recheck | Stale while refreshing | Stale if TBA fails |
| ----------------- | ---------------------- | ----------- | ---------------------------- | ---------------------- | ------------------ |
| Current avatar    | `avatars/581.png`      | 1 day       | 1 day                        | 1 day                  | 7 days             |
| Historical avatar | `avatars/2024/581.png` | 1 day       | 30 days                      | 7 days                 | 1 year             |
| Current `404`     | `avatars/581.png`      | 1 day       | 1 day                        | 1 day                  | —                  |
| Historical `404`  | `avatars/2024/581.png` | 1 day       | 7 days                       | 1 day                  | —                  |

The browser TTL is the response's `max-age`. Cloudflare uses `s-maxage`; after that same freshness window, the Worker checks the R2 object's age and revalidates it with TBA. R2 objects and missing markers are retained until they are refreshed or replaced rather than expiring automatically.

There is intentionally no daily bulk job. A bulk refresh would issue thousands of mostly unnecessary TBA requests. Instead:

1. The first request for a team fetches its avatar from TBA and stores it in R2.
2. Workers Cache serves subsequent requests without running the Worker.
3. After the applicable freshness window, Cloudflare can serve the stale response while the Worker refreshes it in the background.
4. Missing avatars use an empty object with `missing` metadata at the avatar's R2 key so repeated requests do not hit TBA.

Current and year-specific avatars use separate R2 keys. Requesting a historical avatar never changes the default current avatar.

Workers Cache is enabled in `cloudflare.config.ts` and caches responses before the Worker executes. Hono's cache middleware is intentionally not used because it relies on the lower-level, data-center-local Cache API and would duplicate this cache layer.
