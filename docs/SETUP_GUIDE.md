# Setup Guide

How to run HaulVeyra on your own computer. Set up the backend first, then the [frontend](#frontend).

## Requirements

- Git
- Python 3.12 or later. The project is developed and tested with Python 3.13 on Windows.
- Node.js 22.12 or later, for the frontend
- Internet access for the external providers and map tiles
- Accounts for:

| Provider | Needed for | Key |
|---|---|---|
| [TomTom](https://developer.tomtom.com/) | Truck routes | App ID and API key |
| [Geoapify](https://www.geoapify.com/) | Location search | API key |
| Open-Meteo, Photon, Valhalla | Weather and fallbacks | None |
| OpenFreeMap | Background map | None |

## Installation

**1. Clone the repository**

```bash
git clone https://github.com/Sadasiba2001/HaulVeyra.git
cd HaulVeyra/Backend
```

Run the backend commands from the `Backend` folder.

**2. Create and activate a virtual environment**

Windows PowerShell:

```powershell
python -m venv venv
venv\Scripts\Activate.ps1
```

Linux or macOS:

```bash
python3 -m venv venv
source venv/bin/activate
```

**3. Install the dependencies**

```bash
pip install -r requirements.txt
```

**4. Create the environment file**

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Linux or macOS:

```bash
cp .env.example .env
```

Open `.env` and replace the example values of `SECRET_KEY`, `TOMTOM_APP_ID`, `TOMTOM_API_KEY` and `GEOAPIFY_API_KEY`. Everything else can stay as it is. Generate a secret key with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(50))"
```

Never commit `.env`. It is already excluded from Git.

**5. Create the database tables**

```bash
python manage.py migrate
```

This creates a local SQLite file for Django's built-in apps. The API itself stores no data.

**6. Start the server**

```bash
python manage.py runserver 8001
```

The frontend expects port 8001 by default. Any free port works if you also change `BACKEND_PROXY_TARGET`.

**7. Check that it works**

```bash
curl http://127.0.0.1:8001/api/v1/health/
```

The response should contain `"service": "HaulVeyra"`. In Windows PowerShell, use `curl.exe` instead of `curl`.

## Frontend

Keep the backend running, and use a second terminal in the `Frontend` folder.

**1. Install the dependencies**

```bash
npm install
```

**2. Create the environment file**

Use `Copy-Item .env.example .env.local` in Windows PowerShell, or `cp .env.example .env.local` on Linux and macOS. Change `BACKEND_PROXY_TARGET` if the backend does not use port 8001.

**3. Start it**

```bash
npm run dev
```

Open `http://localhost:5174`. The header shows **Connected** when the backend can be reached.

To try the production build, run `npm run build` and then `npm run preview`.

| Variable | Purpose | Default |
|---|---|---|
| `VITE_API_BASE_URL` | API address used by the browser: a path, or a full URL | `/api/v1` |
| `VITE_API_TIMEOUT_MS` | Time limit for short requests, in milliseconds | `15000` |
| `BACKEND_PROXY_TARGET` | Backend that the local server forwards `/api` to | `http://127.0.0.1:8001` |

`VITE_` values become part of the public JavaScript, so never put secrets in them.

## Testing with Postman

1. Choose **Import** and paste a cURL command from [BACKEND_API.md](BACKEND_API.md). Change the port if needed.
2. Postman does not fill in `$DEPARTURE_TIME`. Replace it, and the quotes around it, with one quoted time within the next 10 days that has a UTC offset.
3. Send the trip planning request. Allow at least 60 seconds for a response in the Postman settings.
4. Copy `data.timeline_token` from the response into the timeline request.

Trip planning is limited to 5 requests a minute. Each request uses your provider quotas.

## Running the tests

```bash
python manage.py check
python manage.py test
```

For the frontend, run `npm test` in the `Frontend` folder.

The required backend variables must be set, but the tests make no external requests. See [TESTING.md](TESTING.md).

## Environment variables

Settings are read from `Backend/.env`. Variables set in the shell take priority over the file. An empty value counts as not set.

Formats: *boolean* is `True` or `False`; *rate* is a number and a period, such as `5/minute` (`second`, `minute`, `hour` or `day`).

### Django

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `SECRET_KEY` | Signs timeline tokens and Django data | Yes | - | Long random text |
| `DEBUG` | Shows detailed errors; never use in production | No | `False` | Boolean |
| `ALLOWED_HOSTS` | Host names the server answers to | When `DEBUG` is off | Empty | Comma-separated names |

### Security

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `HTTPS_ONLY` | Redirects HTTP to HTTPS and secures cookies | No | `False` | Boolean |
| `HSTS_SECONDS` | Tells browsers to use only HTTPS; needs `HTTPS_ONLY` | No | `0` | Whole number |
| `TRUSTED_PROXY_COUNT` | Proxies in front of the server. With `0`, `X-Forwarded-For` is ignored | No | `0` | Whole number |

### Logging

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `LOG_LEVEL` | Lowest level that is logged | No | `INFO` | `DEBUG`, `INFO`, `WARNING`, `ERROR` or `CRITICAL` |

### HTTP client

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `EXTERNAL_API_USER_AGENT` | Name sent to the providers | No | `truck-route-planner/1.0` | Text |
| `HTTP_CONNECT_TIMEOUT_SECONDS` | Time to connect to a provider | No | `5` | Number above 0 |
| `HTTP_READ_TIMEOUT_SECONDS` | Time to wait for location search data | No | `10` | Number above 0 |

### Geocoding

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `SUPPORTED_COUNTRY_CODES` | Countries for search and trips, separated by commas | No | `US,IN` | Codes listed in `countries.py` |
| `GEOCODING_API_URL` | Geoapify address; the last part is replaced with `autocomplete`, `search` or `reverse` | Yes | - | URL, as in `.env.example` |
| `GEOAPIFY_API_KEY` | Geoapify key | Yes | - | Text |
| `PHOTON_API_URL` | Photon address | No | Public server | URL |
| `GEOCODING_FALLBACK_ENABLED` | Use Photon when Geoapify is unavailable | No | `True` | Boolean |

### Routing

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `TOMTOM_APP_ID` | TomTom application ID. Checked at startup, but not sent in requests | Yes | - | Text |
| `TOMTOM_API_KEY` | TomTom key | Yes | - | Text |
| `TOMTOM_ROUTING_API_URL` | TomTom routing address | No | Calculate Route v1 | URL |
| `TOMTOM_COPYRIGHT_API_URL` | TomTom credit text address | No | Caption API v2 | URL |
| `VALHALLA_API_URL` | Valhalla address | No | Public server | URL |
| `ROUTING_FALLBACK_ENABLED` | Use Valhalla when TomTom is unavailable | No | `True` | Boolean |
| `ROUTING_READ_TIMEOUT_SECONDS` | Time to wait for routes | No | `30` | Number above 0 |
| `DEFAULT_EMPTY_TRUCK_WEIGHT_LB` | Truck weight used when none is sent | No | `35000` | Number above 0 |
| `MAXIMUM_CARGO_WEIGHT_LB` | Largest accepted cargo weight | No | `100000` | Number above 0 |

### Weather

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `OPEN_METEO_API_URL` | Forecast address | No | Open-Meteo free API | URL |
| `WEATHER_READ_TIMEOUT_SECONDS` | Time to wait for forecasts | No | `15` | Number above 0 |
| `WEATHER_MAX_BATCH_SIZE` | Locations in one call | No | `500` | Whole number above 0 |
| `WEATHER_MAX_CONCURRENT_REQUESTS` | Calls at the same time for one trip | No | `4` | Whole number above 0 |
| `WEATHER_LOCATIONS_PER_MINUTE` | Quota per minute | No | `600` | Whole number above 0 |
| `WEATHER_LOCATIONS_PER_HOUR` | Quota per hour | No | `5000` | Whole number above 0 |
| `WEATHER_LOCATIONS_PER_DAY` | Quota per day | No | `10000` | Whole number above 0 |
| `WEATHER_MAX_QUOTA_WAIT_SECONDS` | Longest wait for free quota | No | `5` | Number, 0 or more |

The three quotas match the limits of Open-Meteo's free API. Do not raise them without a paid plan.

### Cache

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `WEATHER_CACHE_TTL_SECONDS` | How long forecasts are reused | No | `1800` | Whole number above 0 |
| `REDIS_URL` | Shared cache for several processes | No | Empty: memory | `redis://` URL |

`REDIS_URL` needs the `redis` Python package, which is not installed by default. See [DEPLOYMENT.md](DEPLOYMENT.md#several-server-processes).

### Rate limiting

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `GEOCODING_RATE_LIMIT` | Shared limit per client for autocomplete and reverse geocoding | No | `60/minute` | Rate |
| `ROUTING_RATE_LIMIT` | Route requests per client | No | `10/minute` | Rate |
| `WEATHER_TIMELINE_RATE_LIMIT` | Timeline requests per client | No | `20/minute` | Rate |
| `TRIP_PLANNING_RATE_LIMIT` | Trip requests per client | No | `5/minute` | Rate |

### Trip planning

| Variable | Purpose | Required | Default | Format |
|---|---|---|---|---|
| `TRIP_PLANNING_TIMEOUT_SECONDS` | Time limit for a trip or timeline | No | `60` | Number above 0 |
| `TRIP_PLANNING_MAX_CONCURRENT_REQUESTS` | Trips planned at the same time | No | `4` | Whole number above 0 |
| `TIMELINE_TOKEN_TTL_SECONDS` | How long a timeline token is valid | No | `86400` | Whole number above 0 |

## Troubleshooting

| Problem | Cause and solution |
|---|---|
| `Invalid environment configuration: ...` | The message names each missing or invalid variable. Correct it in `.env` |
| `ALLOWED_HOSTS must be set when DEBUG is disabled` | Add your host names, for example `localhost,127.0.0.1` |
| `REDIS_URL requires the redis package to be installed` | Remove `REDIS_URL`, or install the package |
| PowerShell will not run `Activate.ps1` | Run `Set-ExecutionPolicy -Scope Process RemoteSigned`, then try again |
| The health check returns something other than HaulVeyra | Another program is using the port. Start the server on another one, for example `python manage.py runserver 8002` |
| The page shows that the backend is not connected | Start the backend, and check that `BACKEND_PROXY_TARGET` has the same port. Restart `npm run dev` after changing it |
| "Use my location" does not work | Allow location access for the page in the browser. Browsers allow it only over HTTPS or on `localhost` |
| The background map is missing | The browser cannot reach `tiles.openfreemap.org`. Routes and weather still work |
| The page says the map cannot be shown | The browser has no WebGL 2. Turn on hardware acceleration, or use another browser |
| `external_service_error` (502) on every search or trip | A provider rejected the request. Check your API keys |
| `Request was throttled` (429) | Wait for the time in `Retry-After` |
| `Departure time must not be in the past` | Set `DEPARTURE_TIME` again, or enter a later time |
| 301 redirect, or an error about a slash | Add the slash at the end of the URL |
| Risk is `unknown` with `quota_exhausted` | Wait a minute and try again, or use a longer interval |
