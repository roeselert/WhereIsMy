# WhereIsMy

A small PWA that captures photos together with their GPS coordinates and keeps
them in IndexedDB on the device.

## Run locally

`start.sh` serves the `public/` folder with nginx in Docker:

```bash
./start.sh
```

The app is then available at <http://localhost:3000>.

Camera and geolocation only work on `https:` or on `localhost`, so use the
`localhost` address rather than the machine's LAN IP. Stop the container again
with `docker stop nginx-server`.

## Test

Open <http://localhost:3000/test.html> in a browser. The page loads the app in
an iframe, runs the UI tests against it and prints a pass/fail list plus a
summary. There is no CLI runner yet.

## Cache and updates

The service worker precaches the app shell, so it also starts offline. Cached
files are revalidated after a minute, and every release gets its own cache
(`CACHE_VERSION` in `public/sw.js`, kept in sync with `public/VERSION`).

If a build ever seems stuck, the **🔄 Check for Updates** button in the app
drops all caches, re-checks the service worker and reloads. Saved photos live
in IndexedDB and are not touched by this.

## Deployment

Pushing to `main` triggers `.github/workflows/deploy-to-public.yml`, which
copies `index.html` and `public/` to the `public` branch. All paths in the app
are relative, so it can be served from a sub path such as `/WhereIsMy/public/`.

## Todos
- public and dev branch (DONE)
- pipeline to copy only public content to public branch (DONE)
- proper test framework
- refactor app.js (DONE)
- Place VERSION in root and exclude from deletion
- Enhance the pipeline to add COMMIT also in root
