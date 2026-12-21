# Architecture

HaulVeyra has two parts: a Django API and a React application. The browser talks only to the API, which calls the external providers. The one exception is the background map, which the browser loads from OpenFreeMap.

The backend is a modular monolith: one Django project, one deployment, and one Django app for each area of the system. The apps call each other as normal Python code. Only location search, routing and weather data come from outside.

For request and response details, see [BACKEND_API.md](BACKEND_API.md).

## System overview

```mermaid
flowchart LR
    Client["React application"] -->|JSON over HTTP| API["Django backend"]
    Client -->|map tiles| OpenFreeMap
    API --> Cache["Django cache<br/>memory by default"]
    API --> Geoapify
    API -.->|fallback| Photon
    API --> TomTom
    API -.->|fallback| Valhalla
    API --> OpenMeteo["Open-Meteo"]
```

Trips are not stored: each response holds everything the client needs.

## Project layout

```text
Backend/
├── config/         Settings, environment, logging, cache and root URLs
├── src/
│   ├── apps/       One Django app per area
│   └── common/     Code shared by the apps
├── manage.py
└── requirements.txt
```

### Apps

| App | Responsibility | Has endpoints |
|---|---|---|
| `health` | Report that the service is running | Yes |
| `geocoding` | Search for places and find the address of a point | Yes |
| `routing` | Find distinct truck routes | Yes |
| `checkpoints` | Place checkpoints on a route and work out arrival times | No |
| `weather` | Load, cache and select hourly forecasts | No |
| `risk` | Turn weather and cargo weight into a risk level | No |
| `route_analysis` | Summarise, rank and recommend routes | No |
| `trip_planning` | Run the whole workflow and build the weather timeline | Yes |

### Dependencies between apps

`trip_planning` uses the other apps; none of them uses `trip_planning`. There are no circular dependencies.

| App | Depends on |
|---|---|
| `health`, `geocoding`, `routing`, `weather` | No other app |
| `checkpoints` | `routing` |
| `risk` | `weather` |
| `route_analysis` | `checkpoints`, `risk`, `routing`, `weather` |
| `trip_planning` | `checkpoints`, `risk`, `route_analysis`, `routing`, `weather` |

`src/common/` never imports from `src/apps/`, except in tests.

### Layers inside an app

An app has only the layers it needs.

| Layer | Responsibility |
|---|---|
| URLs | Map a path to a controller |
| Controllers | Validate the request, call one service, return the response |
| Serializers | Define and validate input, and shape output |
| Services | Application logic |
| Interfaces | Describe what a provider must offer, as Python protocols |
| Providers | Call one external API and convert its response to our own types |
| Entities | Immutable data classes passed between layers |
| Dependencies | Build the services with their settings, once per process |

There are no repositories or database models, because the application stores no data of its own. SQLite is configured only for Django's built-in apps, such as admin and sessions.

## Request lifecycle

```mermaid
sequenceDiagram
    participant C as Client
    participant M as Middleware
    participant V as Controller
    participant S as Serializer
    participant A as Service
    C->>M: Request
    M->>M: Set or accept the request ID
    M->>V: Route by URL
    V->>V: Check the client rate limit
    V->>S: Validate the input
    V->>A: Call the service
    A-->>V: Result or application error
    Note over V: Errors go to the central exception handler
    V-->>M: Standard JSON response
    M->>M: Compress if accepted, log the request
    M-->>C: Response with X-Request-ID
```

## Trip planning workflow

`TripPlanningService` runs these steps in order. The whole request shares one time limit, 60 seconds by default.

```mermaid
flowchart TD
    A["Validated trip request"] --> B{"Free planning slot?"}
    B -- No --> X["429 error"]
    B -- Yes --> C["Find truck routes"]
    C --> D["Remove foreign and near-identical routes"]
    D --> E["Place checkpoints and work out arrival times"]
    E --> F["Get the forecast for each checkpoint"]
    F --> G["Assess the risk at each checkpoint"]
    G --> H["Summarise and rank the routes"]
    H --> I["Recommend a route, or explain why not"]
    I --> J["Response with a signed timeline token"]
```

A routing failure ends the request with an error. A weather failure does not: the routes are returned with `unknown` risk. A route that cannot be analysed is listed separately, and the others continue.

### Timeline token

The 0-48 hour timeline needs the checkpoint positions of a planned trip. The server does not store them. They go to the client in a signed token, which the client sends back. The signature stops a client from changing the positions, cargo weight or departure time.

## External providers

```mermaid
flowchart TD
    A["Service"] --> B["Primary provider"]
    B --> C["HTTP client:<br/>rate limit, timeout, retries"]
    C --> D{"Result"}
    D -- Success --> E["Convert to our own types"]
    D -- "Unavailable, rate limited or timed out" --> F{"Fallback available?"}
    D -- "Rejected or malformed" --> G["Application error"]
    F -- Yes --> H["Fallback provider"]
    F -- No --> G
    H --> E
```

| Purpose | Primary | Fallback | Our limit per process |
|---|---|---|---|
| Location search | Geoapify | Photon | 5 / 1 requests a second |
| Truck routing | TomTom | Valhalla | 5 / 1 requests a second |
| Weather | Open-Meteo | None | 600 locations a minute, 5,000 an hour, 10,000 a day |

- **Connection pooling:** all providers share one `httpx.Client`. Idle connections stay open for 60 seconds, which avoids a new TLS handshake for each trip.
- **Retries:** location search and routing are tried up to three times after connection failures and statuses 408, 429, 500, 502, 503 and 504. Read timeouts, invalid requests and rejected keys are not retried. A `Retry-After` longer than 4 seconds ends the attempts.
- **Time limit:** each call is shortened to the time left for the trip. No call starts after that, and a slow response is cut off.
- **More routes:** `WaypointAlternativesProvider` wraps the TomTom provider and searches for extra routes when needed. See [RISK_AND_RECOMMENDATION.md](RISK_AND_RECOMMENDATION.md#route-options).
- **Credit text:** TomTom's current copyright text is read from its caption API and kept for a day.
- **Fallback limits:** Valhalla refuses trips over about 930 straight-line miles and ignores traffic.

**Countries.** `src/common/geography/countries.py` holds the area, time zones and routing notice of each supported country, and `SUPPORTED_COUNTRY_CODES` turns them on. Geocoding, validation and routing all read this one list. A trip must stay inside one country.

Routing responses are never cached, because TomTom's terms restrict it.

## Weather and risk

```mermaid
flowchart TD
    A["Checkpoint positions and arrival times"] --> B["Round to 0.01 degrees and remove duplicates"]
    B --> C{"Complete forecast in cache?"}
    C -- Yes --> F["Select the hour for each arrival"]
    C -- No --> D{"Quota and time left?"}
    D -- Yes --> E["Request up to 500 locations per call"]
    D -- No --> U["Mark as unavailable"]
    E --> F
    F --> G["Classify wind, rain and snow"]
    G --> H["Apply cargo weight rules to wind"]
    H --> I["Use the highest risk"]
    U --> K["Risk is unknown"]
```

- One forecast covers at least 48 hours after departure, so the timeline can reuse it.
- Forecasts are cached for 30 minutes. Only complete ones are stored; partial or failed ones are requested again.
- The quota counts locations, as Open-Meteo does. When the minute's quota is used up, the request waits up to 5 seconds and marks the rest `quota_exhausted`.
- Locations are requested route by route, so at least one route is usually complete.
- A failed weather call is tried once more if quota is left, and the retry counts towards it. A rate-limited call is not retried.

## Shared infrastructure

### Configuration

`config/env_config.py` reads and checks every environment variable at startup. A missing or invalid value stops the application with a message that names the variable but not its value. See [SETUP_GUIDE.md](SETUP_GUIDE.md#environment-variables).

### Errors

Services raise application errors such as `RouteNotFoundError`. One exception handler turns them into the standard error response and status code. Unexpected errors are logged in full, but the client gets only a general message.

### Logging

- Logs go to the console with a UTC time, level, logger name and request ID.
- There is one line per request and one per external call. Trip planning also logs the time spent in each stage.
- Bodies, query strings, headers and cookies are not logged. Configured secrets and common credential formats are removed from all log text.

### Limits

| Limit | Purpose |
|---|---|
| Client rate limit | Requests per IP address for each endpoint |
| Planning slots | Trips planned at the same time, 4 by default |
| Provider rate limits | Requests a second to each provider |
| Weather quota | Locations a minute, hour and day |

Cache, limits and quotas live in the memory of each process by default. See [DEPLOYMENT.md](DEPLOYMENT.md#several-server-processes) before running more than one process.

## Frontend

The application has one screen: a trip panel, a map and a forecast bar. On a phone, the trip panel becomes a sheet that can be dragged.

### Features

| Feature | Responsibility |
|---|---|
| `trip-planner` | Form, choosing locations, validation and the planning request |
| `routes` | Route comparison, recommendation and checkpoint details |
| `map` | Map, route lines, draggable markers, choosing a point, weather shading and controls |
| `weather` | Timeline request, layers, legend and forecast slider |
| `connection` | Backend status |

Shared components are in `components/`, and the API client is in `lib/api/`. There are no circular imports.

### Data flow

```mermaid
flowchart LR
    Form["Trip form"] --> Plan["POST trips/plan"]
    Plan --> Query["TanStack Query"]
    Query --> Timeline["POST weather/timeline, once"]
    Timeline --> Query
    Query --> Panel["Route comparison"]
    Query --> Map["Map and weather shading"]
    Store["Zustand: route, checkpoint,<br/>layer, hour"] --> Panel
    Store --> Map
    Panel --> Store
    Map --> Store
```

- **Server data** stays in TanStack Query. **Choices** stay in small Zustand stores, so moving the slider does not redraw the whole page.
- **Locations** from search, coordinates, the map, a marker or the device all pass through `use-location-selection.ts`, which updates the form, country, time zone and validation together.
- **Units** are converted only for display. Requests always use the backend's units.
- The frontend never calculates risk, ranking or the recommendation.

### Weather shading

A custom WebGL 2 layer draws a band along each route.

- The band shape is built once for each trip. A new hour replaces only the colors.
- It is drawn at half resolution and then blended over the map, below the route lines.
- Overlapping parts use the average color and the highest opacity, never a sum. Density therefore cannot look like stronger weather.
- Wind, rain and snow change gradually between checkpoints. Risk keeps its level until the next checkpoint, as in the backend.
- Locations without a forecast are not shaded.

### When something fails

| Problem | Result |
|---|---|
| Timeline request fails | Routes and arrival weather stay; the user can try again |
| Background map does not load | Routes and weather stay on a plain background |
| No WebGL 2 | A message replaces the map; the panel still works |
| Unexpected error in the map | An error boundary keeps the rest of the page working |

## Main decisions

| Decision | Reason |
|---|---|
| Modular monolith | The workflow is one sequence of steps, so separate services would add network calls and deployments without a benefit |
| No stored trips | Nothing needs them, and routing results may not be cached |
| Providers behind interfaces | A provider can be replaced or tested without changing the services |
| Signed token for the timeline | Keeps the server stateless without trusting client data |
| Risk thresholds in code | They are fixed project rules, not deployment settings |
| Strict ranking instead of a score | Each recommendation can be explained by one deciding value |
| Whole timeline in one response | The slider can move without new requests |
| MapLibre with OpenFreeMap | Open source, needs no key, and the map can use the application's colors |
| Own weather layer | A standard heatmap adds nearby points together, which would exaggerate the weather |
| Map code loaded separately | The form can be used before the map has loaded |
