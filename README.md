# HaulVeyra

HaulVeyra is a trip planning service for truck drivers in the United States. It compares truck routes using the weather expected along each one, so a driver can see where wind, rain or snow is likely to be a problem before leaving.

The weather at the start of a long trip says little about the weather 500 miles away. HaulVeyra places checkpoints along each route, estimates when the truck will reach them, and uses the forecast for that place and time. A checkpoint reached at 6 PM is judged by the 6 PM forecast, not by the forecast at departure.

Bad weather lowers a route's rank, and routes with No Travel conditions are never recommended. Among routes with equal risk, the fastest is preferred.

The backend is complete. The frontend has not been started.

## Features

Available in the backend API:

- **Location search:** autocomplete for US cities and addresses.
- **Truck routes:** up to three different routes, based on the truck's size, weight and axles.
- **Checkpoints:** points every 10, 25 or 50 miles, each with an estimated arrival time.
- **Weather at arrival:** wind, gusts, rain and snowfall for each checkpoint.
- **Risk levels:** Low, Moderate, High, Severe or No Travel. Strong wind can raise the level further for heavier cargo.
- **Recommendation:** routes are ranked by risk and travel time, with a reason.
- **Missing weather:** reported as unknown, never as low risk.
- **48-hour timeline:** hourly weather and risk along the routes, as GeoJSON.
- **Request limits:** protect the service and the provider quotas.

Not built yet: the web interface with a map, weather heatmap and forecast slider.

## Technology Stack

| Area | Used |
|---|---|
| Backend | Python, Django, Django REST Framework |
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
├── docs/
└── README.md
```

## Quick Start

You need Python 3.12 or later, and free API keys from [TomTom](https://developer.tomtom.com/) and [Geoapify](https://www.geoapify.com/). These commands are for Windows PowerShell. The [setup guide](docs/SETUP_GUIDE.md) also covers Linux and macOS.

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
python manage.py runserver
```

Open `http://127.0.0.1:8000/api/v1/health/` to check that it works.

## API Overview

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health/` | Check that the service is running |
| GET | `/api/v1/geocoding/autocomplete/` | Search for US locations |
| POST | `/api/v1/routing/routes/` | Get truck routes without weather |
| POST | `/api/v1/trips/plan/` | Compare routes by weather risk and get a recommendation |
| POST | `/api/v1/weather/timeline/` | Get the 48-hour forecast along a planned trip |

## Documentation

| Document | Contents |
|---|---|
| [Setup guide](docs/SETUP_GUIDE.md) | Installation, environment variables, troubleshooting |
| [API reference](docs/BACKEND_API.md) | Requests, responses and errors |
| [Frontend integration](docs/FRONTEND_INTEGRATION.md) | Using the API from React and TypeScript |
| [Risk and recommendation](docs/RISK_AND_RECOMMENDATION.md) | Weather thresholds, cargo rules and ranking |
| [Architecture](docs/ARCHITECTURE.md) | Structure, workflow and design decisions |
| [Testing](docs/TESTING.md) | Running tests, live results and untested areas |
| [Deployment](docs/DEPLOYMENT.md) | Production settings and open issues |

## Current Limitations

- **Safety:** a recommendation compares forecasts. It does not guarantee safe travel. Drivers must still check current conditions, road closures and official warnings.
- **Routes:** some trips have fewer than three sensible truck routes. Truck size and weight guide the route, but this is not a legal clearance check.
- **Arrival times:** driver rest breaks are not included, so arrival times on long trips will be too early.
- **Forecasts:** they reach about 15 days ahead, change over time, and are checked only at the checkpoints.
- **Weather quota:** a cross-country trip with 10-mile checkpoints can use up the free allowance and return a partial result. Trying again after a minute usually completes it.
- **Providers:** without a routing provider, trips cannot be planned. Without weather, routes are returned with no recommendation.
- **Licensing:** the TomTom terms for public use are not confirmed, and Open-Meteo's free service is for non-commercial use only. Do not deploy publicly before this is resolved.

## Project Status

| Part | Status |
|---|---|
| Backend API | Complete |
| CORS setup for the frontend | Not started |
| Frontend | Not started |
| Public deployment | Not started; waiting on licensing |
