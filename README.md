# home-frontend

Frontend static site for the home project.

## Build and production

Build the static site:

```bash
npm run build
```

Production is served from `/srv/home-frontend/current` on Oracle AMD-2.
Upload a new versioned release under `/srv/home-frontend/releases/` and switch
the `current` symlink atomically. The legacy Aliyun relay also carries a static
copy for clients whose DNS cache still points to its former address.

The optional Cloudflare frontend Worker remains a fallback:

```bash
HOME_API_BASE_URL=https://home-api.zhaoyouning.com npm run deploy
```

On custom domains, the API address is derived from the frontend hostname:
`home.example.com` uses `home-api.example.com`. This keeps requests on the
domain's accessible entrypoint. For local development or preview hostnames,
set `HOME_API_BASE_URL` to the AMD-2 API hostname.

The frontend Worker serves static assets from `dist` and returns `/config.js`
using the same hostname rule. `HOME_API_BASE_URL` is the fallback for local and
preview environments and can be configured in Cloudflare Settings.
