# HaulVeyra

HaulVeyra is a trip planning service for truck drivers in the United States and India. It compares truck routes using the weather expected along each one, so a driver can see where wind, rain or snow is likely to be a problem before leaving.

The weather at the start of a long trip says little about the weather 500 miles away. HaulVeyra places checkpoints along each route, estimates when the truck will reach them, and uses the forecast for that place and time. A checkpoint reached at 6 PM is judged by the 6 PM forecast, not by the forecast at departure.

Bad weather lowers a route's rank, and routes with No Travel conditions are never recommended. Among routes with equal risk, the fastest is preferred.

It has a Django API and a React web application.

**Live app:** [frontend-eight-jet-50.vercel.app](https://frontend-eight-jet-50.vercel.app). The web application runs on Vercel and the API on Render, both on free plans. The API sleeps when unused, so the first request after a pause can take about a minute.

## Features

- **Location search:** cities, addresses, airports, industrial areas and postcodes in the United States and India. Among similar matches, places near the other end of the trip come first.
- **Match labels:** results that do not match every typed word are marked as partial. If a typed house number is not found, the list says so and offers to choose the point on the map.
- **Other ways to choose a place:** click the map, drag a marker, use your location, or type coordinates such as `20.2961, 85.8245`.
- **Truck routes:** up to three different routes, based on the truck's size, weight and axles.
- **Checkpoints:** points every 10, 25 or 50 miles, each with an estimated arrival time.
- **Weather at arrival:** wind, gusts, rain and snowfall for each checkpoint.
- **Risk levels:** Low, Moderate, High, Severe or No Travel. Strong wind can raise the level further for heavier cargo.
- **Recommendation:** routes are ranked by risk and travel time, with a reason.
- **Missing weather:** reported as unknown, never as low risk.
- **Map:** all routes, checkpoints and risk levels, with details for each checkpoint.
- **Weather heatmap:** risk, wind, gusts, rain or snowfall shown along the routes only.
- **48-hour forecast:** a slider with playback. It loads once, so moving it sends no requests.
- **Units:** miles, pounds and mph, or kilometers, kilograms and km/h.
- **Layouts and themes:** desktop, tablet and phone, in dark and light.
- **Request limits:** protect the service and the provider quotas.

## Technology Stack

| Area | Used |
|---|---|
| Backend | Python, Django, Django REST Framework |
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Frontend data and state | TanStack Query, Zustand, React Hook Form, Zod |
| Map | MapLibre GL, with OpenFreeMap tiles |
| Configuration | Pydantic Settings |
| HTTP client | HTTPX |
| Database | SQLite, used only by Django's built-in apps |
| Location search | Geoapify, with Photon as a fallback |
| Truck routing | TomTom, with Valhalla as a fallback |
| Weather | Open-Meteo |

## How It Works

1. The driver chooses an origin, destination, departure time and cargo weight.
2. The backend finds up to three different truck routes.
3. It places checkpoints on each route and estimates the arrival times.
4. It gets the forecast for each checkpoint at its arrival time.
5. It works out the risk from the wind, rain, snow and cargo weight.
6. It ranks the routes and recommends one, or explains why none can be recommended.
7. The web application shows the result, then loads the 48-hour forecast along the routes.

The backend makes every risk and ranking decision. The frontend only displays them.

## Project Structure

```text
HaulVeyra/
├── Backend/
│   ├── config/              Settings, environment, logging and URLs
│   ├── src/
│   │   ├── apps/            health, geocoding, routing, checkpoints,
│   │   │                    weather, risk, route_analysis, trip_planning
│   │   └── common/          HTTP client, errors, logging and limits
│   ├── .env.example
│   ├── manage.py
│   └── requirements.txt
├── Frontend/
│   ├── src/
│   │   ├── features/        trip-planner, routes, map, weather, connection
│   │   ├── components/      Shared interface components and layout
│   │   ├── config/          Environment, countries and risk levels
│   │   ├── lib/             API client, units and formatting
│   │   ├── stores/          Interface state
│   │   └── styles/          Design tokens
│   ├── .env.example
│   └── package.json
├── docs/
└── README.md
```

## Quick Start

You need Python 3.12 or later, Node.js 22.12 or later, and free API keys from [TomTom](https://developer.tomtom.com/) and [Geoapify](https://www.geoapify.com/). These commands are for Windows PowerShell. The [setup guide](docs/SETUP_GUIDE.md) also covers Linux and macOS.

**Backend**

```powershell
git clone https://github.com/Sadasiba2001/HaulVeyra.git
cd HaulVeyra/Backend
python -m venv venv
venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Fill in `SECRET_KEY`, `TOMTOM_APP_ID`, `TOMTOM_API_KEY` and `GEOAPIFY_API_KEY` in `.env`, then run:

```powershell
python manage.py migrate
python manage.py runserver 8001
```

Open `http://127.0.0.1:8001/api/v1/health/` to check that it works.

**Frontend**, in a second terminal, from the `HaulVeyra` folder:

```powershell
cd Frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open `http://localhost:5174`. If the backend uses another port, change `BACKEND_PROXY_TARGET` in `Frontend/.env.local`.

## API Overview

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health/` | Check that the service is running |
| GET | `/api/v1/geocoding/autocomplete/` | Search for places in the supported countries |
| GET | `/api/v1/geocoding/reverse/` | Find the address of a point |
| POST | `/api/v1/routing/routes/` | Get truck routes without weather |
| POST | `/api/v1/trips/plan/` | Compare routes by weather risk and get a recommendation |
| POST | `/api/v1/weather/timeline/` | Get the 48-hour forecast along a planned trip |

## Documentation

| Document | Contents |
|---|---|
| [Setup guide](docs/SETUP_GUIDE.md) | Installation, environment variables, troubleshooting |
| [Frontend](Frontend/README.md) | Commands, structure and design of the web application |
| [API reference](docs/BACKEND_API.md) | Requests, responses and errors |
| [Frontend integration](docs/FRONTEND_INTEGRATION.md) | How the web application uses the API |
| [Risk and recommendation](docs/RISK_AND_RECOMMENDATION.md) | Weather thresholds, cargo rules and ranking |
| [Architecture](docs/ARCHITECTURE.md) | Structure, workflow and design decisions |
| [Testing](docs/TESTING.md) | Running tests, live results and untested areas |
| [Deployment](docs/DEPLOYMENT.md) | Production settings and open issues |

## Current Limitations

- **Safety:** a recommendation compares forecasts. It does not guarantee safe travel. Drivers must still check current conditions, road closures and official warnings.
- **Routes:** some trips have fewer than three sensible truck routes. Truck size and weight guide the route, but this is not a legal clearance check.
- **Countries:** both ends of a trip must be in the same country. Trips across a border are not supported.
- **Location data:** many small businesses and house numbers, especially in India, are missing from the search data. Choose the point on the map when the exact building is not listed. The public Photon server used as the search fallback has no availability guarantee.
- **Trucks in India:** map data for height, width and weight limits is incomplete, and city entry times for trucks are not included. The application says so with each trip.
- **Arrival times:** driver rest breaks are not included, so arrival times on long trips will be too early.
- **Forecasts:** they reach about 15 days ahead, change over time, and are checked only at the checkpoints.
- **Weather quota:** a cross-country trip with 10-mile checkpoints can use up the free allowance and return a partial result. Trying again after a minute usually completes it.
- **Providers:** without a routing provider, trips cannot be planned. Without weather, routes are returned with no recommendation.
- **Heatmap:** weather is known only at the checkpoints. Colors between them are estimates.
- **Browser:** the map needs WebGL 2. Without it, the routes and weather are still shown as text.
- **Licensing:** TomTom's free access is for internal evaluation only, and Open-Meteo's free service is for non-commercial use only. See [Deployment](docs/DEPLOYMENT.md) before publishing the application.

## Project Status

| Part | Status |
|---|---|
| Backend API | Complete |
| Frontend | Complete |
| CORS | Not set up; not needed, because Vercel passes `/api/` requests to the backend (`Frontend/vercel.json`) |
| Public deployment | Live on [Vercel](https://frontend-eight-jet-50.vercel.app) and Render, free plans. Check the licensing notes in [Deployment](docs/DEPLOYMENT.md) before wider use |
