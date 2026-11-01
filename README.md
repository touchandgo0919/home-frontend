# home-frontend

Frontend static site for the home project.

## Build and production

Build the static site:

```bash
npm run build
```

Production is served only from `/srv/home-frontend/current` on Oracle AMD-2.
From the root repository, build, upload a versioned release and switch the
`current` symlink atomically with:

```bash
./scripts/deploy-frontend.sh
```

`home.zhaoyouning.com/api/` is handled by AMD-2 Nginx on the same origin.
`www.zhaoyouning.com` redirects to the canonical site on AMD-2.
For local development, `HOME_API_BASE_URL` may point to the AMD-2 API hostname.
Run `npm run dev` to build and serve the static site on `127.0.0.1:4173`.
