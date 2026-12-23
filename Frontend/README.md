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

| Folder                      | Contents                                                       |
| --------------------------- | -------------------------------------------------------------- |
| `src/app`                   | Providers and TanStack Query settings                          |
| `src/components/ui`         | shadcn/ui primitives                                           |
| `src/components/common`     | Shared components, such as risk badges and notices             |
| `src/components/layout`     | Header, sidebar, tablet drawer and phone sheet                 |
| `src/config`                | Environment, countries, risk levels and breakpoints            |
| `src/features/connection`   | Backend connection status                                      |
| `src/features/trip-planner` | Trip form, choosing locations and planning request             |
| `src/features/routes`       | Route comparison, recommendation and checkpoint details        |
| `src/features/map`          | Map, routes, checkpoints and weather shading                   |
| `src/features/weather`      | Weather layers, legend and forecast slider                     |
| `src/lib`                   | API client, errors, units and formatting                       |
| `src/stores`                | Interface state: selection, map options, units, country, theme |
| `src/styles`                | Design tokens and global styles                                |

Server data stays in TanStack Query. The stores hold only what the user has chosen.

## Map and weather

- **Background map:** OpenFreeMap vector tiles, drawn in the application's own colors.
- **Weather shading:** a custom WebGL 2 layer that colors a band along each route. Where bands overlap, colors are averaged and never added, so nearby checkpoints do not look like worse weather.
- **Missing weather:** left unshaded.
- **Forecast slider:** all 49 hours are loaded once. Moving the slider only changes colors.
- **Loading:** the MapLibre bundle loads separately from the rest of the page. It is about 1 MB (about 265 KB with gzip), plus a 507 KB worker.

## Choosing a location

| Way         | How it works                                                                     |
| ----------- | -------------------------------------------------------------------------------- |
| Search      | Suggestions from the chosen country. Nearby places come first among similar ones |
| Coordinates | Latitude, then longitude, in the search field: `20.2961, 85.8245`                |
| Map         | Click an empty place, or use the map button beside a field                       |
| Marker      | Drag the origin or destination. An invalid move can be put back                  |
| My location | Asked for only when the button is pressed. It needs HTTPS, except on `localhost` |

- Every way creates the same `SelectedLocation` object and applies it in `use-location-selection.ts`.
- Search results that do not match every typed word are marked "Partial". If a typed house number is not found, the list offers the map instead.
- The chosen point is kept exactly. If the nearest address is more than 100 m away, the text starts with "Near".
- Addresses are looked up after a click or drag ends, never while the map or marker moves.
- After a change, the previous result stays visible and is marked as out of date. Routes are requested only by **Analyze routes**.
- The current position is never stored or tracked.

To add a country, add it to `src/config/countries.ts` here, and to `countries.py` and `SUPPORTED_COUNTRY_CODES` in the backend.

## Units and time zones

- The backend always uses miles, pounds, mph and inches per hour. `src/lib/units.ts` converts values only when they are shown or typed, so switching units sends no request and changes no result.
- Checkpoint spacing stays 10, 25 or 50 miles, shown as 16, 40 or 80 km.
- Departure uses the time zone of the origin, and arrival that of the destination, including daylight saving time.
- The unit and country choices are kept in `localStorage`.

## Conventions

- Colors are defined only in `src/styles/tokens.css`. The map reads the same values.
- Risk is always shown with a shape and a label, never by color alone.
- Risk levels, ranking and the recommendation come from the backend and are never recalculated here.
