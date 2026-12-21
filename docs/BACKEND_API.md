# HaulVeyra Backend API

## 1. Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health/` | Check that the service is running |
| GET | `/api/v1/geocoding/autocomplete/` | Search for US locations |
| POST | `/api/v1/routing/routes/` | Get up to three truck routes |
| POST | `/api/v1/trips/plan/` | Plan a trip with weather risk and a recommendation |
| POST | `/api/v1/weather/timeline/` | Get the 0-48 hour forecast along a planned trip |

- Request bodies must be JSON.
- No authentication is required.
- Every response includes an `X-Request-ID` header. You may send your own: 8-64 letters, digits, dots, underscores or hyphens. Anything else is replaced.

### Response format

Success:

```json
{ "success": true, "message": "Service is healthy", "data": {} }
```

Error:

```json
{ "success": false, "message": "No truck route is available for this trip", "errors": { "code": "route_not_found" } }
```

Validation errors list the fields instead of a code:

```json
{ "success": false, "message": "Validation failed", "errors": { "cargo_weight_lb": ["This field is required."] } }
```

## 2. Health check

`GET /api/v1/health/`

```json
{
  "success": true,
  "message": "Service is healthy",
  "data": { "status": "healthy", "service": "HaulVeyra" }
}
```

It does not contact external providers.

## 3. Location autocomplete

`GET /api/v1/geocoding/autocomplete/?query=Chicago&limit=5`

| Parameter | Required | Rules |
|---|---|---|
| `query` | Yes | 3-200 characters after trimming |
| `limit` | No | 1-10, default 5 |

```json
{
  "success": true,
  "message": "Locations retrieved successfully",
  "data": {
    "provider": "geoapify",
    "locations": [
      {
        "name": "Chicago",
        "formatted_address": "Chicago, IL, United States of America",
        "latitude": 41.8755616,
        "longitude": -87.6244212,
        "city": "Chicago",
        "state": "Illinois",
        "country": "United States",
        "timezone": "America/Chicago"
      }
    ],
    "attributions": [
      { "text": "Powered by Geoapify", "url": "https://www.geoapify.com/" },
      { "text": "© OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright" }
    ]
  }
}
```

- Missing details are `null`. Photon never supplies a timezone.
- No match returns an empty `locations` list.
- The frontend must display `attributions`.

## 4. Truck routes

`POST /api/v1/routing/routes/`

```json
{
  "origin": { "latitude": 41.8781, "longitude": -87.6298 },
  "destination": { "latitude": 39.7392, "longitude": -104.9903 },
  "departure_time": "2026-12-22T08:00:00-06:00",
  "cargo_weight_lb": 40000
}
```

| Field | Required | Default | Rules |
|---|---|---|---|
| `origin`, `destination` | Yes | - | Inside the United States, and different from each other |
| `departure_time` | Yes | - | ISO 8601 with a UTC offset; from now to 10 days ahead |
| `cargo_weight_lb` | Yes | - | 0-100,000 |
| `empty_truck_weight_lb` | No | 35,000 | 5,000-80,000 |
| `truck_height_ft` | No | 13.5 | 6-20 |
| `truck_width_ft` | No | 8.5 | 5-20 |
| `truck_length_ft` | No | 70.5 | 15-150 |
| `axle_count` | No | 5 | 2-20 |
| `axle_weight_lb` | No | 20,000 | 1,000-50,000 |

A departure up to 5 minutes in the past is accepted, to allow for clock differences.

The 100,000 lb cargo cap is set by `MAXIMUM_CARGO_WEIGHT_LB` and only catches typing mistakes. It is not a legal limit.

```json
{
  "success": true,
  "message": "Routes retrieved successfully",
  "data": {
    "provider": "tomtom",
    "truck": {
      "cargo_weight_lb": 40000.0,
      "empty_weight_lb": 35000.0,
      "total_weight_lb": 75000.0,
      "height_ft": 13.5,
      "width_ft": 8.5,
      "length_ft": 70.5,
      "axle_count": 5,
      "axle_weight_lb": 20000.0
    },
    "requested_route_count": 3,
    "routes": [
      {
        "distance_miles": 1019.7,
        "duration_seconds": 51639.0,
        "departure_time": "2026-12-22T14:00:00Z",
        "arrival_time": "2026-12-23T04:20:39Z",
        "geometry": { "encoded_polyline": "...", "precision": 5 },
        "timing_points": [
          { "point_index": 0, "distance_miles": 0.0, "elapsed_seconds": 0.0 },
          { "point_index": 11166, "distance_miles": 1019.7, "elapsed_seconds": 51639.0 }
        ]
      }
    ],
    "explanation": null,
    "notices": [
      "Travel times exclude mandatory driver rest breaks.",
      "Routes are planning estimates and do not guarantee legal truck clearance or safe travel."
    ],
    "attributions": [{ "text": "© TomTom", "url": "https://www.tomtom.com/" }]
  }
}
```

The example is shortened, and its times are illustrative.

- **Cargo weight** is kept separate because the wind rules use it. Providers receive the total weight.
- **Fewer than three routes:** `explanation` says how many were found. Routes are never invented.
- **Duplicates:** a route is dropped when at least 80% of it follows a route already in the list.
- **Borders:** routes that leave the United States are dropped.
- **Geometry** is an encoded polyline to keep responses small. **Read `precision` each time:** TomTom uses 5 and Valhalla uses 6.
- **Timing points:** `point_index` is a position in the decoded polyline.

## 5. Trip planning

`POST /api/v1/trips/plan/`

This runs the whole workflow: routes, checkpoints, weather at each arrival time, risk and ranking.

It takes the same fields as section 4, plus:

| Field | Required | Default | Rules |
|---|---|---|---|
| `checkpoint_interval_miles` | No | 25 | 10, 25 or 50 |

```json
{
  "origin": { "latitude": 41.8781, "longitude": -87.6298 },
  "destination": { "latitude": 39.7684, "longitude": -86.1581 },
  "departure_time": "2026-12-22T08:00:00-06:00",
  "cargo_weight_lb": 35000,
  "checkpoint_interval_miles": 25
}
```

Response `data` (shortened, illustrative values):

```json
{
  "trip": {
    "origin": { "latitude": 41.8781, "longitude": -87.6298 },
    "destination": { "latitude": 39.7684, "longitude": -86.1581 },
    "departure_time": "2026-12-22T14:00:00Z",
    "checkpoint_interval_miles": 25,
    "truck": { "cargo_weight_lb": 35000.0, "total_weight_lb": 70000.0 }
  },
  "routing_provider": "tomtom",
  "weather_provider": "open_meteo",
  "requested_route_count": 3,
  "analysis_status": "complete",
  "forecast_freshness": { "oldest_retrieved_at": "2026-12-21T13:16:36Z", "newest_retrieved_at": "2026-12-21T13:16:36Z" },
  "recommendation": {
    "outcome": "recommended",
    "route_id": "route-1",
    "is_provisional": false,
    "provisional_reason": null,
    "explanation": "Recommended over route-2 on travel time: 3 h 19 min compared with 4 h 8 min."
  },
  "routes": [
    {
      "id": "route-1",
      "rank": 1,
      "is_recommended": true,
      "recommendation_reason": "Recommended over route-2 on travel time: ...",
      "distance_miles": 191.7,
      "duration_seconds": 11952.0,
      "departure_time": "2026-12-22T14:00:00Z",
      "arrival_time": "2026-12-22T17:19:12Z",
      "geometry": { "encoded_polyline": "...", "precision": 5 },
      "risk_summary": {
        "overall_risk": "high",
        "eligibility": "eligible",
        "exclusion_reasons": [],
        "average_risk_score": 0.261,
        "hazardous_miles": 25.0,
        "hazardous_distance_percent": 13.0,
        "primary_hazards": ["wind"],
        "risk_distribution": [{ "risk_level": "high", "checkpoint_count": 1, "miles": 25.0 }],
        "hazardous_sections": [
          {
            "risk_level": "high",
            "hazards": ["wind"],
            "start_checkpoint_id": "route-1-checkpoint-4",
            "end_checkpoint_id": "route-1-checkpoint-5",
            "start_mile": 75.0,
            "end_mile": 100.0,
            "length_miles": 25.0,
            "start_time": "2026-12-22T15:18:08Z",
            "end_time": "2026-12-22T15:43:40Z"
          }
        ],
        "weather_completeness_percent": 100.0,
        "incomplete_weather_miles": 0.0
      },
      "checkpoints": [
        {
          "id": "route-1-checkpoint-4",
          "sequence": 4,
          "latitude": 41.011859,
          "longitude": -87.270945,
          "distance_miles": 75.0,
          "arrival_time": "2026-12-22T15:18:08Z",
          "elapsed_seconds": 4688,
          "timing_method": "interpolated",
          "weather": {
            "status": "available",
            "issue": null,
            "wind_speed_mph": 36.0,
            "wind_gust_mph": 48.0,
            "rain_in_per_hour": 0.0,
            "snowfall_in_per_hour": 0.0,
            "wind_forecast_time": "2026-12-22T15:00:00Z",
            "precipitation_period_start": "2026-12-22T15:00:00Z",
            "precipitation_period_end": "2026-12-22T16:00:00Z",
            "retrieved_at": "2026-12-21T13:16:36Z"
          },
          "risk": {
            "overall_risk": "high",
            "cargo_weight_category": "over_30000_lb",
            "hazards": [
              {
                "hazard": "wind",
                "risk_level": "high",
                "measurement": 36.0,
                "unit": "mph",
                "is_raised_by_cargo_weight": false
              }
            ],
            "primary_hazards": ["wind"],
            "triggered_hazards": ["wind"],
            "reasons": ["Sustained wind of 36 mph is in the High range."],
            "weather_completeness_percent": 100.0
          }
        }
      ]
    }
  ],
  "timeline_token": "...",
  "failed_routes": [],
  "warnings": [],
  "limitations": ["Travel times exclude mandatory driver rest breaks."],
  "attributions": [{ "text": "Weather data by Open-Meteo.com", "url": "https://open-meteo.com/" }]
}
```

`routes` is sorted by rank. `warnings` apply to this trip; `limitations` always apply.

| Field | Values |
|---|---|
| `recommendation.outcome` | `recommended`, `insufficient_weather_data`, `do_not_travel` |
| `analysis_status` | `complete`, or `partial` when any weather is missing or a route failed |
| `eligibility` | `eligible`, `incomplete_weather`, `no_travel` |
| Risk levels | `low`, `moderate`, `high`, `severe`, `no_travel`, `unknown` |
| `timing_method` | `provider`, `interpolated`, `estimated` |
| `weather.status` | `available`, `partial`, `unavailable` |
| `weather.issue` | `missing_values`, `outside_forecast_range`, `provider_unavailable`, `quota_exhausted`, `time_limit_reached` |
| `exclusion_reasons[].code` | `no_travel_conditions`, or any `weather.issue` value |

### Partial results

| Situation | Response |
|---|---|
| All routes fully assessed | `analysis_status: complete`, normal recommendation |
| One route recommended, another has missing weather or failed | `is_provisional: true`, with the reason |
| No route has complete weather | `insufficient_weather_data`, `route_id: null` |
| Every route has No Travel conditions | `do_not_travel`, `route_id: null` |
| Routing failed | An error, because nothing useful is left to show |

- **Show the provisional reason to the user.** The recommendation can change once the missing weather arrives. In a live Seattle-Miami test, route-1 was provisional; about a minute later, with all weather loaded, route-3 won.
- A route that already has No Travel conditions does not make the result provisional, because more weather cannot make it eligible.
- A route is never described as safe, and missing weather is never shown as Low.
- `exclusion_reasons` lists why a route cannot be recommended, with the number of checkpoints affected.
- `weather_completeness_percent` is the coverage of each route.
- To complete a partial result, send the same request again after a minute. Forecasts already loaded are reused.
- A route that cannot be analysed is listed in `failed_routes`.

## 6. Weather timeline and corridor

`POST /api/v1/weather/timeline/`

Returns the 0-48 hour forecast for every checkpoint location of a planned trip, ready to draw as a heatmap.

```json
{ "timeline_token": "<value from the trip planning response>" }
```

- **Request it once per planned trip.** The response holds all 49 hours, so moving the slider needs no request.
- **The token** is signed by the server and holds the departure time, cargo weight, interval and checkpoint positions. It can be read but not changed. Client-supplied route IDs, weather or risk values are ignored.
- The token expires after 24 hours (`TIMELINE_TOKEN_TTL_SECONDS`). Nothing about the route is stored on the server.
- Cached forecasts are reused. A provider request is made only for locations that are missing or expired.

Response `data` (shortened, illustrative values):

```json
{
  "trip": { "departure_time": "2026-12-22T14:00:00Z", "cargo_weight_lb": 35000.0, "checkpoint_interval_miles": 25 },
  "weather_provider": "open_meteo",
  "hours": [
    {
      "offset_hours": 0,
      "time": "2026-12-22T14:00:00Z",
      "wind_forecast_time": "2026-12-22T14:00:00Z",
      "precipitation_period_start": "2026-12-22T14:00:00Z",
      "precipitation_period_end": "2026-12-22T15:00:00Z",
      "coverage_percent": 100.0
    }
  ],
  "corridor": {
    "type": "FeatureCollection",
    "features": [
      {
        "type": "Feature",
        "id": "sample-1",
        "geometry": { "type": "Point", "coordinates": [-87.63, 41.88] },
        "properties": {
          "route_ids": ["route-1", "route-2"],
          "checkpoint_ids": ["route-1-checkpoint-1", "route-2-checkpoint-1"],
          "forecast_grid_position": [-87.62, 41.87],
          "issues": [],
          "wind_speed_mph": [12.4, 13.1],
          "wind_gust_mph": [20.1, 22.0],
          "rain_in_per_hour": [0.0, 0.0],
          "snowfall_in_per_hour": [0.0, 0.0],
          "risk_levels": ["low", "low"]
        }
      }
    ]
  },
  "coverage_percent": 100.0,
  "forecast_freshness": { "oldest_retrieved_at": "2026-12-21T13:16:36Z", "newest_retrieved_at": "2026-12-21T13:16:36Z" },
  "limitations": ["..."],
  "attributions": [{ "text": "Weather data by Open-Meteo.com", "url": "https://open-meteo.com/" }]
}
```

- Each list in `properties` has 49 values. **Position `n` matches `hours[n]`**, which is departure + `n` hours, in UTC.
- Units are mph and inches per hour. Hours are matched to forecasts as described in section 7.
- Coordinates are `[longitude, latitude]`, as GeoJSON requires.
- **Missing hours** are `null` with risk `unknown`, and the cause is in `issues`. Do not draw them as Low.

**Forecast exploration, not a new trip:** every location is shown at the same moment. It is not the weather when the truck arrives there. To see a different departure time, plan the trip again.

**Drawing the heatmap correctly**
- `geometry` is the requested location, rounded to 0.01 degrees. `forecast_grid_position` is the centre of the weather model cell that supplied the values.
- The backend does not interpolate. Colour drawn between points is an estimate, so label it that way.
- Shared roads produce one point that lists all its routes, so overlapping routes do not add intensity.
- Colour by the measurement or `risk_levels`, never by the number of points.

## 7. How trips are calculated

"PDF" marks a rule from the assessment. "Ours" marks an implementation decision.

### Checkpoints and arrival times

| Rule | Source |
|---|---|
| A checkpoint every 10, 25 or 50 miles | PDF |
| 25 miles by default | Ours |
| Measured along the route, scaled to the provider's distance | Ours |
| Origin and destination included; no regular checkpoint within 0.1 mile of the destination | Ours |

Arrival times come from the provider's timing points:

- `provider`: the provider gave the time at this place.
- `interpolated`: calculated between two provider timing points.
- `estimated`: calculated from average speed, because detailed timing was missing.

### Weather

| Measurement | Unit | Forecast hour used for a 14:20 arrival |
|---|---|---|
| Sustained wind | mph | 14:00, the nearest hour |
| Gusts | mph | 15:00, the maximum for 14:00-15:00 |
| Rain + showers | in/hr | 15:00, the total for 14:00-15:00 |
| Snowfall | in/hr | 15:00, the total for 14:00-15:00 |

- An arrival at exactly 14:00 uses the hour that is starting, 14:00-15:00.
- Total precipitation is not used, because it includes melted snow.
- Missing, negative or invalid values are treated as missing, never as zero.
- Locations are rounded to 0.01 degrees, so shared parts of routes are requested once.
- Forecasts cover at least 48 hours after departure and are cached for 30 minutes. Only complete forecasts are cached; incomplete or failed ones are requested again.

### Risk (PDF)

| Condition | Low | Moderate | High | Severe | No Travel |
|---|---|---|---|---|---|
| Wind (mph) | < 25 | 25 to < 35 | 35 to < 45 | 45 to < 55 | ≥ 55 |
| Rain (in/hr) | < 0.10 | 0.10 to < 0.25 | 0.25 to < 0.50 | 0.50 to 1.00 | > 1.00 |
| Snow (in/hr) | < 0.5 | 0.5 to < 1.0 | 1.0 to < 2.0 | 2.0 to 3.0 | > 3.0 |

| Load rule (PDF) | Result |
|---|---|
| Wind 55 mph or more, any cargo | No Travel |
| Wind 45 to < 55 mph, cargo over 30,000 lb | No Travel |
| Wind 35 to < 45 mph, cargo over 40,000 lb | Severe |

Our decisions:

- The PDF leaves gaps such as 34-35 mph and shares limits such as 0.25. Each level therefore starts at its lower limit.
- Checkpoint risk is the highest of wind, rain and snow.
- Load rules use cargo weight only, not total truck weight.
- Gusts are shown but do not change the risk.
- If a measurement is missing, the risk is `unknown`, unless another measurement already shows Moderate or worse. Then that known risk is shown and the checkpoint is still marked incomplete.

The thresholds are in `src/apps/risk/policy.py`. They are not environment variables, because the assessment fixes them.

### Ranking

The PDF order is strict; no weighted score is used:

1. Fewest Severe miles
2. Fewest High miles
3. Lowest average risk
4. Shortest travel time

Our additions:

- A checkpoint's risk applies to the road up to the next checkpoint.
- Average risk is weighted by distance: Low 0, Moderate 1, High 2, Severe 3, No Travel 4.
- Routes with No Travel conditions, or any missing weather, are never recommended. They rank below fully assessed routes.
- Travel times are compared in whole minutes. Remaining ties use distance, then the provider's order.

## 8. Performance

Measured on a development computer on 2026-12-21. Live runs are single runs, so provider times vary between them.

**Changes**

| Change | Before | After | How it was measured |
|---|---|---|---|
| Gzip responses | 511 KB | 120 KB | Live, Chicago-Denver, 10 mi |
| Gzip responses | 1,614 KB | 393-404 KB | Live, Seattle-Miami, 10 mi |
| Keep idle provider connections for 60 s (was 5 s) | 542-1,006 ms | 141-146 ms | 3 weather calls, each after 6 s idle |
| Remove unused `computeTravelTimeFor` | 2.73 s | 2.64 s | Median of 4 TomTom calls; same routes. Too small to be sure |
| Lighter risk check for the timeline | 376 ms | 79 ms | Synthetic, 1,021 locations |

**Live requests over HTTP, after the changes**

| Request | Total | Routing | Weather | Sent |
|---|---|---|---|---|
| Chicago-Indianapolis, 25 mi | 1.4 s | 1.2 s | 0.2 s | 26 KB |
| Chicago-Denver, 25 mi | 3.1 s | 2.7 s | 0.3 s | 108 KB |
| Chicago-Denver, 10 mi, no cache | 4.6 s | 2.7 s | 1.8 s | 120 KB |
| Chicago-Denver, 10 mi, cached weather | 3.1 s | 3.0 s | 0.01 s | 120 KB |
| Its timeline, 350 locations | 0.1 s | - | cached | 68 KB |
| Seattle-Miami, 10 mi | 9.2-11.9 s | 8.4 s in the run logged | - | 393-404 KB |
| Its timeline, 961 locations | 0.3 s | - | cached | 183 KB |
| Three Chicago-Indianapolis trips at once | 3.2 s for all | - | - | 25-30 KB each |

- **Total trip time did not clearly improve.** TomTom takes most of it, and its results cannot be cached.
- Our own processing takes under 0.3 s for the longest synthetic trip (1,023 checkpoints).
- Clients must send `Accept-Encoding: gzip`; browsers do this automatically. Response content is unchanged.
- Each trip has a 60-second budget. No provider call starts after it ends, and a slow response is cut off.

## 9. Errors

| Status | Code | Cause |
|---|---|---|
| 400 | Field names | Invalid input |
| 400 | `parse_error` | Malformed JSON |
| 400 | `location_not_routable` | A point is not near a truck-accessible road |
| 400 | `outside_united_states` | The trip leaves the United States |
| 400 | `invalid_timeline_token` | The timeline token was changed or is not valid |
| 400 | `expired_timeline_token` | Plan the trip again to get a new token |
| 404 | `route_not_found` | No truck route exists |
| 405 | `method_not_allowed` | Wrong HTTP method |
| 415 | `unsupported_media_type` | Body is not JSON |
| 429 | `throttled` | Too many requests from this client; wait for `Retry-After` seconds |
| 429 | `too_many_concurrent_requests` | The server is already planning its maximum number of trips; wait for `Retry-After` seconds |
| 500 | `internal_server_error` | Unexpected failure |
| 502 | `invalid_route_geometry` | No route had a usable shape |
| 502 | `external_service_error` | Provider rejected the request, or sent an invalid response |
| 503 | `external_service_unavailable` | Provider is down or rate limited |
| 504 | `external_service_timeout` | Provider was too slow |

Unknown URLs return Django's HTML 404 page.

## 10. Environment variables

Required:

`SECRET_KEY`, `TOMTOM_APP_ID`, `TOMTOM_API_KEY`, `GEOCODING_API_URL`, `GEOAPIFY_API_KEY`

`ALLOWED_HOSTS` is also required when `DEBUG` is off.

Optional:

| Variable | Default |
|---|---|
| `DEBUG` | `False` |
| `LOG_LEVEL` | `INFO` |
| `EXTERNAL_API_USER_AGENT` | `truck-route-planner/1.0` |
| `HTTP_CONNECT_TIMEOUT_SECONDS` | `5` |
| `HTTP_READ_TIMEOUT_SECONDS` | `10` |
| `PHOTON_API_URL` | Photon public server |
| `GEOCODING_FALLBACK_ENABLED` | `True` |
| `TOMTOM_ROUTING_API_URL` | TomTom Calculate Route v1 |
| `VALHALLA_API_URL` | FOSSGIS public server |
| `ROUTING_FALLBACK_ENABLED` | `True` |
| `ROUTING_READ_TIMEOUT_SECONDS` | `30` |
| `DEFAULT_EMPTY_TRUCK_WEIGHT_LB` | `35000` |
| `MAXIMUM_CARGO_WEIGHT_LB` | `100000` |
| `OPEN_METEO_API_URL` | Open-Meteo forecast API |
| `WEATHER_READ_TIMEOUT_SECONDS` | `15` |
| `WEATHER_MAX_BATCH_SIZE` | `500` locations per request |
| `WEATHER_MAX_CONCURRENT_REQUESTS` | `4` |
| `WEATHER_LOCATIONS_PER_MINUTE` | `600` |
| `WEATHER_LOCATIONS_PER_HOUR` | `5000` |
| `WEATHER_LOCATIONS_PER_DAY` | `10000` |
| `WEATHER_MAX_QUOTA_WAIT_SECONDS` | `5` |
| `WEATHER_CACHE_TTL_SECONDS` | `1800` |
| `TRIP_PLANNING_TIMEOUT_SECONDS` | `60`; also applies to the timeline |
| `TRIP_PLANNING_MAX_CONCURRENT_REQUESTS` | `4` per process |
| `TIMELINE_TOKEN_TTL_SECONDS` | `86400` |
| `TRUSTED_PROXY_COUNT` | `0` |
| `GEOCODING_RATE_LIMIT` | `60/minute` |
| `ROUTING_RATE_LIMIT` | `10/minute` |
| `WEATHER_TIMELINE_RATE_LIMIT` | `20/minute` |
| `TRIP_PLANNING_RATE_LIMIT` | `5/minute` |
| `REDIS_URL` | Empty: memory of each process |

The Geoapify autocomplete address is built from `GEOCODING_API_URL` by replacing its last part with `autocomplete`.

## 11. Rate limits and provider behaviour

### Client rate limits

- Limits apply per IP address and per endpoint. Invalid requests count towards the limit. Health checks are not limited.
- Rates use the form `number/second`, `minute`, `hour` or `day`.
- **Behind a proxy**, set `TRUSTED_PROXY_COUNT` to the number of proxies you control. With `0`, `X-Forwarded-For` is ignored. A wrong value lets clients fake their address, or makes everyone share one limit.
- Users behind the same network address share a limit.

### One process or several

| | Default | With `REDIS_URL` |
|---|---|---|
| Client rate limits | Per process | Shared, but simultaneous requests to different processes can slightly exceed them |
| Forecast cache and weather quota | Per process | Shared |
| Trips planned at the same time | Per process | Per process |
| TomTom, Geoapify and fallback request rates | Per process | Per process |

By default, two processes allow twice the limits, and a restart resets them. Run one process, divide the limits, or use Redis.

**Redis has not been tested against a real server.** It needs the `redis` Python package, which is not installed. The backend refuses to start if `REDIS_URL` is set without it. The shared weather quota counts in fixed windows, so usage can briefly reach twice a limit where two windows meet.

### Providers

| Provider | Role | Limit applied per process |
|---|---|---|
| Geoapify | Geocoding | 5 requests/second |
| Photon | Geocoding fallback | 1 request/second |
| TomTom | Routing | 5 requests/second |
| Valhalla | Routing fallback | 1 request/second |
| Open-Meteo | Weather | 600 locations/minute, 5,000/hour, 10,000/day |

**Retries:** up to three attempts for connection failures, 408, 429, 500, 502, 503 and 504. Read timeouts, invalid requests and rejected credentials are not retried. A `Retry-After` longer than 4 seconds ends the attempts.

**Fallback:** used only when the primary provider is unavailable, rate limited or timed out. Rejected credentials, invalid requests and "no route" answers do not trigger it.

**Open-Meteo limits:** every location counts as one call. When the quota is used up, the request waits up to 5 seconds, then marks the remaining checkpoints `quota_exhausted`. Locations are requested route by route, so at least one route is usually complete. Trying again a minute later reuses the cached part. A failed weather request is tried once more, only if quota is left, and the retry counts towards the quota. A rate-limited request is not retried. Forecasts reach 15 days ahead.

**Valhalla limits:** trips over about 930 straight-line miles are refused, long trips often return fewer than three routes, and traffic is ignored.

## 12. Logging

- Logs go to the console with a UTC timestamp, level, logger name and request ID.
- One line is written per request, and one per external call attempt.
- Trip planning also logs the duration of each stage: routing, checkpoints, weather and risk analysis.
- Query strings, bodies, headers and cookies are not logged.
- Configured secrets, URL query strings and common credential formats are removed from all log text, including stack traces.

## 13. Testing

From the `Backend` folder:

```
python manage.py check
python manage.py test
```

Tests use mocked providers and make no external requests.

## 14. Outstanding limitations

**Licensing: this blocks public deployment until resolved**
- TomTom's archived terms may limit accounts without a Subscription Plan to internal evaluation. Confirm on the [live terms](https://docs.tomtom.com/legal/terms-and-conditions).
- TomTom responses must not be cached on the server, and the backend does not cache them.
- TomTom asks for its Copyright API to be used for credits. The backend currently returns a fixed "© TomTom" text.
- The frontend must show every entry in `attributions`: TomTom, Open-Meteo, Geoapify and OpenStreetMap, depending on the providers used.
- This document repeats the assessment's risk thresholds. Check that you may publish them before making the repository public.
- Open-Meteo's free service is for non-commercial use only, and its credit must be shown.
- The assessment PDF and plan, the API research and the API validation report are private and excluded from Git. TomTom's terms restrict published comparisons. Do not force-add these files.
- The public Photon and Valhalla servers are for light use. Turn the fallbacks off, or host your own, for real traffic.

**Technical**
- Client limits are per IP address, so many addresses together can still use up the provider quotas.
- Limits, quotas and the forecast cache are kept per process by default (section 11). Redis support is untested against a real server.
- Seattle-Miami at 10 miles needs about 960 forecast locations, more than one minute's quota. The first result is partial.
- Weather is sampled on the route only, not to either side of it.
- TomTom and Geoapify daily or monthly quotas are not tracked.
- When weather is incomplete, the recommendation covers only fully assessed routes. It can change once the missing data is available.
- When TomTom returns fewer than three routes, waypoint-based alternatives are not attempted.
- Vehicle size and weight guide the route but are not a legal clearance check.
- Travel times exclude driver rest breaks.
