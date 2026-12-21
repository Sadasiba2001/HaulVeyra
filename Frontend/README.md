# HaulVeyra frontend

The web application for HaulVeyra. It plans a trip, compares truck routes, and shows them on a map with the weather along the way.

## Run it

You need Node.js 22.12 or later and the [HaulVeyra backend](../docs/SETUP_GUIDE.md).

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:5174`. The development server forwards `/api` to `BACKEND_PROXY_TARGET`, which is `http://127.0.0.1:8001` by default. Start the backend with `python manage.py runserver 8001`, or change the setting.

## Commands

| Command                | Purpose                              |
| ---------------------- | ------------------------------------ |
| `npm run dev`          | Start the development server         |
| `npm run build`        | Check types and build for production |
| `npm run preview`      | Serve the production build locally   |
| `npm run typecheck`    | Check types                          |
| `npm run lint`         | Run ESLint                           |
| `npm test`             | Run the tests                        |
| `npm run format`       | Format the code                      |
| `npm run format:check` | Check the formatting                 |

## Environment variables

| Variable               | Purpose                                                                   | Default                 |
| ---------------------- | ------------------------------------------------------------------------- | ----------------------- |
| `VITE_API_BASE_URL`    | API address used by the browser: a path, or a full URL                    | `/api/v1`               |
| `VITE_API_TIMEOUT_MS`  | Time limit for short requests, in milliseconds                            | `15000`                 |
| `BACKEND_PROXY_TARGET` | Backend used by `npm run dev` and `npm run preview`; not sent to browsers | `http://127.0.0.1:8001` |

`VITE_` values are read when the application is built and are visible to everyone. Never put a key or password in them. Provider API keys stay in the backend.

## Structure

| Folder                      | Contents                                                      |
| --------------------------- | ------------------------------------------------------------- |
| `src/app`                   | Providers and TanStack Query settings                         |
| `src/components/ui`         | shadcn/ui primitives                                          |
| `src/components/common`     | Shared components, such as risk badges and notices            |
| `src/components/layout`     | Header, sidebar, tablet drawer and phone sheet                |
| `src/config`                | Environment, risk levels and breakpoints                      |
| `src/features/connection`   | Backend connection status                                     |
| `src/features/trip-planner` | Trip form, location search and planning request               |
| `src/features/routes`       | Route comparison, recommendation and checkpoint details       |
| `src/features/map`          | Map, routes, checkpoints and weather shading                  |
| `src/features/weather`      | Weather layers, legend and forecast slider                    |
| `src/lib`                   | API client, errors and formatting                             |
| `src/stores`                | Interface state: selection, map options, forecast hour, theme |
| `src/styles`                | Design tokens and global styles                               |

Server data stays in TanStack Query. The stores hold only what the user has chosen.

## Map and weather

- **Background map:** OpenFreeMap vector tiles, drawn in the application's own colors.
- **Weather shading:** a custom WebGL 2 layer that colors a band along each route. Where bands overlap, colors are averaged and never added, so nearby checkpoints do not look like worse weather.
- **Missing weather:** left unshaded.
- **Forecast slider:** all 49 hours are loaded once. Moving the slider only changes colors.
- **Loading:** the map code is about 1 MB (277 KB compressed), plus a 507 KB worker. It is loaded separately from the rest of the page.

## Conventions

- Colors are defined only in `src/styles/tokens.css`. The map reads the same values.
- Risk is always shown with a shape and a label, never by color alone.
- Risk levels, ranking and the recommendation come from the backend and are never recalculated here.
