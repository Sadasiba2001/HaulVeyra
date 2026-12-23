# Backend API

This is the contract of the HaulVeyra backend. Example values are illustrative, and long lists are shortened.

Related documents: [frontend integration](FRONTEND_INTEGRATION.md), [risk and recommendation rules](RISK_AND_RECOMMENDATION.md).

## Endpoints

| Method | URL | Purpose | Limit per client |
|---|---|---|---|
| GET | `/api/v1/health/` | Check that the service is running | None |
| GET | `/api/v1/geocoding/autocomplete/` | Search for places in the supported countries | 60 a minute |
| GET | `/api/v1/geocoding/reverse/` | Find the address of a point | Shared with search |
| POST | `/api/v1/routing/routes/` | Get truck routes without weather | 10 a minute |
| POST | `/api/v1/trips/plan/` | Plan a trip with weather risk and a recommendation | 5 a minute |
| POST | `/api/v1/weather/timeline/` | Get the 0-48 hour forecast along a planned trip | 20 a minute |

The limits are defaults and can be changed in the [settings](SETUP_GUIDE.md#rate-limiting).

## Conventions

### Requests

- The local base URL is `http://127.0.0.1:8001`.
- Always include the trailing slash.
- No authentication is needed.
- POST bodies must be JSON with `Content-Type: application/json`, up to 256 KB. Unknown fields are ignored.
- Send `Accept-Encoding: gzip` to receive compressed responses. Browsers do this automatically.

### Data formats

| Data | Format |
|---|---|
| Dates and times in requests | ISO 8601 with a UTC offset, such as `2026-12-22T08:00:00-06:00` |
| Dates and times in responses | UTC, such as `2026-12-22T14:00:00Z`; may include fractions of a second |
| Coordinates | `latitude` and `longitude` fields. GeoJSON positions are `[longitude, latitude]` |
| Distance, duration | Miles, seconds |
| Weight, size | Pounds, feet |
| Wind, rain and snowfall | mph, inches per hour |

### Request ID

Every response has an `X-Request-ID` header, which also appears in the server logs. You can send your own: 8-64 letters, digits, dots, underscores or hyphens. Any other value is replaced.

### Success response

```json
{ "success": true, "message": "Service is healthy", "data": {} }
```

### Error response

```json
{
  "success": false,
  "message": "No truck route is available for this trip",
  "errors": { "code": "route_not_found" }
}
```

### Validation errors

Validation errors list field names instead of a `code`. Nested fields are nested in the same way, and errors about a whole object use `non_field_errors`.

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": {
    "origin": {
      "latitude": ["Ensure this value is less than or equal to 90."],
      "longitude": ["This field is required."]
    },
    "destination": { "non_field_errors": ["Location must be within United States or India."] },
    "departure_time": ["Include a UTC offset, for example 2026-01-31T08:00:00-06:00."]
  }
}
```

### Rate limits

Limits apply to each IP address and endpoint. Invalid requests count too. A 429 response has a `Retry-After` header with the number of seconds to wait.

```http
HTTP/1.1 429 Too Many Requests
Retry-After: 45

{ "success": false, "message": "Request was throttled. Expected available in 45 seconds.", "errors": { "code": "throttled" } }
```

Trip planning also returns 429 with the code `too_many_concurrent_requests` when the server is already planning its maximum number of trips.

### Attribution

`attributions` lists the credits for the data in a response. Clients must display all of them, with their links.

## Health check

`GET /api/v1/health/`

Does not contact external providers. Returns 200.

```bash
curl http://127.0.0.1:8001/api/v1/health/
```

```json
{
  "success": true,
  "message": "Service is healthy",
  "data": { "status": "healthy", "service": "HaulVeyra" }
}
```

## Location autocomplete

`GET /api/v1/geocoding/autocomplete/`

| Query parameter | Type | Required | Default | Rules |
|---|---|---|---|---|
| `query` | string | Yes | - | 3-200 characters after trimming |
| `limit` | integer | No | 5 | 1-10 |
| `country` | string | No | All supported | `US` or `IN` |
| `near_latitude`, `near_longitude` | number | No | - | Places near this point come first; send both or neither |

```bash
curl "http://127.0.0.1:8001/api/v1/geocoding/autocomplete/?query=Chicago&country=US&limit=5"
```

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
        "district": "Cook County",
        "state": "Illinois",
        "postcode": null,
        "country": "United States",
        "country_code": "US",
        "timezone": "America/Chicago",
        "type": "city",
        "match": "full"
      }
    ],
    "missing_house_number": null,
    "attributions": [
      { "text": "Powered by Geoapify", "url": "https://www.geoapify.com/" },
      { "text": "© OpenStreetMap contributors", "url": "https://www.openstreetmap.org/copyright" }
    ]
  }
}
```

- `provider` is `geoapify` or `photon`.
- `type` is `address`, `airport`, `area`, `city`, `district`, `industrial`, `place`, `postcode`, `state`, `station` or `street`.
- `name`, `city`, `district`, `state`, `postcode` and `timezone` can be `null`. Photon returns no time zone; it is filled in only for a country that has one, such as India.
- Results are ordered by how well they match the text, then by importance and by distance from the `near` point. Distance only decides between similar matches. Duplicates are removed.
- `match` is `full` when every typed word, and the typed house number if any, is found in the result. Otherwise it is `partial`. A `full` match can still be a street or an area, so use `type` for the precision.
- A house number is a number at the start of the text, such as `21/136` or `233`. It counts as found only when the provider confirms that building. If no result has it, `missing_house_number` holds the typed number; otherwise it is `null`.
- If nothing matches, `locations` is empty and the status is still 200.

Status codes: 200, 400, 429, 502, 503, 504.

## Address of a point

`GET /api/v1/geocoding/reverse/`

| Query parameter | Type | Required | Rules |
|---|---|---|---|
| `latitude` | number | Yes | -90 to 90 |
| `longitude` | number | Yes | -180 to 180 |

```bash
curl "http://127.0.0.1:8001/api/v1/geocoding/reverse/?latitude=20.2961&longitude=85.8245"
```

```json
{
  "success": true,
  "message": "Location retrieved successfully",
  "data": {
    "provider": "geoapify",
    "location": { "formatted_address": "...", "latitude": 20.2961, "longitude": 85.8245, "timezone": "Asia/Kolkata", "...": "..." },
    "nearest_address": { "latitude": 20.2965484, "longitude": 85.8246467, "distance_meters": 52.2 },
    "attributions": []
  }
}
```

- `location` has the same fields as a search result. Its coordinates are always the point that was sent.
- `nearest_address` is where the address itself is. It is `null` when there is no address, and `formatted_address` then contains the coordinates.
- A point at sea or in another country returns 400 `location_outside_supported_area`.

Status codes: 200, 400, 429, 502, 503, 504.

## Truck routes

`POST /api/v1/routing/routes/`

Returns routes without weather or risk. Most clients should use [trip planning](#trip-planning) instead, which includes the routes.

| Field | Type | Required | Default | Rules |
|---|---|---|---|---|
| `origin` | object | Yes | - | `latitude` and `longitude`, inside a supported country |
| `destination` | object | Yes | - | As above, in the same country as the origin, and different from it |
| `departure_time` | string | Yes | - | UTC offset required; from now to 10 days ahead |
| `cargo_weight_lb` | number | Yes | - | 0-100,000 |
| `empty_truck_weight_lb` | number | No | 35,000 | 5,000-80,000 |
| `truck_height_ft` | number | No | 13.5 | 6-20 |
| `truck_width_ft` | number | No | 8.5 | 5-20 |
| `truck_length_ft` | number | No | 70.5 | 15-150 |
| `axle_count` | integer | No | 5 | 2-20 |
| `axle_weight_lb` | number | No | 20,000 | 1,000-50,000 |

- A departure up to 5 minutes in the past is accepted, to allow for clock differences.
- The cargo limit only catches typing mistakes. It is not a legal limit.
- The US check uses simple rectangles, so places just over the border can pass it. Routes that leave the country are removed later.

The departure must be in the future, so the examples calculate it. Run this first in Bash, with Python available. It sets a departure 24 hours from now:

```bash
DEPARTURE_TIME=$(python -c "from datetime import datetime, timedelta, timezone; print((datetime.now(timezone.utc) + timedelta(days=1)).isoformat(timespec='seconds'))")
```

The dates in the example responses come from an earlier request.

```bash
curl -X POST http://127.0.0.1:8001/api/v1/routing/routes/ \
  -H "Content-Type: application/json" \
  -d '{"origin":{"latitude":41.8781,"longitude":-87.6298},"destination":{"latitude":39.7392,"longitude":-104.9903},"departure_time":"'"$DEPARTURE_TIME"'","cargo_weight_lb":35000}'
```

```json
{
  "success": true,
  "message": "Routes retrieved successfully",
  "data": {
    "provider": "tomtom",
    "truck": {
      "cargo_weight_lb": 35000.0,
      "empty_weight_lb": 35000.0,
      "total_weight_lb": 70000.0,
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
          { "point_index": 0, "distance_miles": 0.0, "elapsed_seconds": 0.0 }
        ]
      }
    ],
    "explanation": null,
    "notices": ["Travel times exclude mandatory driver rest breaks."],
    "attributions": [{ "text": "©TomTom", "url": "https://www.tomtom.com/" }]
  }
}
```

- `provider` is `tomtom` or `valhalla`.
- `geometry` is an encoded polyline. **Use the `precision` value to decode it:** TomTom uses 5 and Valhalla uses 6.
- `point_index` is a position in the decoded polyline.
- `explanation` is text when fewer than three routes were found, otherwise `null`.

Status codes: 200, 400, 404, 413, 415, 429, 502, 503, 504.

## Trip planning

`POST /api/v1/trips/plan/`

Finds routes, checks the weather at each checkpoint when the truck arrives, and recommends a route. It can take up to 60 seconds; long trips usually take about 10.

It takes all fields from [truck routes](#truck-routes), and:

| Field | Type | Required | Default | Rules |
|---|---|---|---|---|
| `checkpoint_interval_miles` | integer | No | 25 | 10, 25 or 50 |

This uses `DEPARTURE_TIME` from [truck routes](#truck-routes):

```bash
curl -X POST http://127.0.0.1:8001/api/v1/trips/plan/ \
  -H "Content-Type: application/json" \
  -d '{"origin":{"latitude":41.8781,"longitude":-87.6298},"destination":{"latitude":39.7684,"longitude":-86.1581},"departure_time":"'"$DEPARTURE_TIME"'","cargo_weight_lb":35000,"checkpoint_interval_miles":25}'
```

```json
{
  "success": true,
  "message": "Trip planned successfully",
  "data": {
    "trip": {
      "origin": { "latitude": 41.8781, "longitude": -87.6298 },
      "destination": { "latitude": 39.7684, "longitude": -86.1581 },
      "departure_time": "2026-12-22T14:00:00Z",
      "checkpoint_interval_miles": 25,
      "cargo_weight_category": "over_30000_lb",
      "truck": {
        "cargo_weight_lb": 35000.0,
        "empty_weight_lb": 35000.0,
        "total_weight_lb": 70000.0,
        "height_ft": 13.5,
        "width_ft": 8.5,
        "length_ft": 70.5,
        "axle_count": 5,
        "axle_weight_lb": 20000.0
      }
    },
    "routing_provider": "tomtom",
    "weather_provider": "open_meteo",
    "requested_route_count": 3,
    "analysis_status": "complete",
    "forecast_freshness": {
      "oldest_retrieved_at": "2026-12-21T13:16:36Z",
      "newest_retrieved_at": "2026-12-21T13:16:36Z"
    },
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
        "recommendation_reason": "Recommended over route-2 on travel time: 3 h 19 min compared with 4 h 8 min.",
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
          "risk_distribution": [
            { "risk_level": "high", "checkpoint_count": 1, "miles": 25.0 }
          ],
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
              "hazards": [
                { "hazard": "wind", "risk_level": "high", "is_raised_by_cargo_weight": false }
              ],
              "primary_hazards": ["wind"],
              "reasons": ["Sustained wind of 36 mph is in the High range."],
              "weather_completeness_percent": 100.0
            }
          }
        ]
      }
    ],
    "failed_routes": [],
    "warnings": ["The recommended route still has High weather risk."],
    "limitations": ["Travel times exclude mandatory driver rest breaks."],
    "attributions": [
      { "text": "©TomTom", "url": "https://www.tomtom.com/" },
      { "text": "Weather data by Open-Meteo.com", "url": "https://open-meteo.com/" }
    ],
    "timeline_token": "..."
  }
}
```

### Field notes

| Field | Notes |
|---|---|
| `routes` | Sorted by rank, best first. IDs follow the provider's order, so `route-2` can be ranked first |
| `risk_distribution` | Always has all six risk levels |
| `hazardous_sections` | Parts of the route at High, Severe or No Travel, most serious first |
| `hazards` | Always wind, rain and snow. Their values are in `weather` |
| `failed_routes` | Routes that could not be analysed: `route_id`, `code`, `reason` |
| `warnings` | Apply to this trip |
| `limitations` | General limits, notes about truck data in the country, and a note when extra routes were searched for |
| `timeline_token` | Send it to the [timeline](#weather-timeline) endpoint |

### Possible values

| Field | Values |
|---|---|
| Risk levels | `low`, `moderate`, `high`, `severe`, `no_travel`, `unknown` |
| `outcome` | `recommended`, `insufficient_weather_data`, `do_not_travel` |
| `analysis_status` | `complete`, or `partial` when weather is missing or a route failed |
| `eligibility` | `eligible`, `incomplete_weather`, `no_travel` |
| `cargo_weight_category` | `up_to_30000_lb`, `over_30000_lb`, `over_40000_lb` |
| `hazard` | `wind`, `rain`, `snow` |
| `timing_method` | `provider`, `interpolated`, `estimated` |
| `weather.status` | `available`, `partial`, `unavailable` |
| `weather.issue` | `missing_values`, `outside_forecast_range`, `provider_unavailable`, `quota_exhausted`, `time_limit_reached` |
| `exclusion_reasons[].code` | `no_travel_conditions`, or any `weather.issue` value |

### Fields that can be null

- In `weather`: everything except `status`
- `average_risk_score`, when no risk is known
- `forecast_freshness`, when no weather was loaded
- `recommendation.route_id` and `provisional_reason`

### Partial and missing results

These cases return 200. Check `recommendation` and `analysis_status`, not only the status code.

**Provisional recommendation.** Another route could not be fully checked:

```json
{
  "outcome": "recommended",
  "route_id": "route-1",
  "is_provisional": true,
  "provisional_reason": "Provisional: route-2, route-3 could not be fully assessed. The recommendation may change when the missing data becomes available.",
  "explanation": "Recommended: this is the only route with complete weather data and no No Travel conditions."
}
```

**No recommendation.** `outcome` is `insufficient_weather_data` or `do_not_travel`:

```json
{
  "outcome": "do_not_travel",
  "route_id": null,
  "is_provisional": false,
  "provisional_reason": null,
  "explanation": "Do not travel: every route has No Travel conditions at the planned time."
}
```

**Route with missing weather.** Its `risk_summary` says why it is excluded:

```json
{
  "eligibility": "incomplete_weather",
  "exclusion_reasons": [
    {
      "code": "quota_exhausted",
      "message": "Weather is incomplete: the weather request limit was reached; try again later or use a longer interval.",
      "checkpoint_count": 81
    }
  ]
}
```

After `quota_exhausted`, sending the same request again after about a minute usually completes the result, because loaded forecasts are reused.

Status codes: 200, 400, 404, 413, 415, 429, 502, 503, 504.

## Weather timeline

`POST /api/v1/weather/timeline/`

Returns hourly weather and risk for every checkpoint location of a planned trip, from departure to 48 hours later.

| Field | Type | Required | Rules |
|---|---|---|---|
| `timeline_token` | string | Yes | The value from the trip planning response, up to 200,000 characters; valid for 24 hours |

The token is signed, so it cannot be changed. Route IDs, weather or risk values sent by the client are ignored.

```bash
curl -X POST http://127.0.0.1:8001/api/v1/weather/timeline/ \
  -H "Content-Type: application/json" \
  -d '{"timeline_token":"PASTE_TOKEN_HERE"}'
```

```json
{
  "success": true,
  "message": "Weather timeline retrieved successfully",
  "data": {
    "trip": {
      "departure_time": "2026-12-22T14:00:00Z",
      "cargo_weight_lb": 35000.0,
      "checkpoint_interval_miles": 25
    },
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
    "forecast_freshness": {
      "oldest_retrieved_at": "2026-12-21T13:16:36Z",
      "newest_retrieved_at": "2026-12-21T13:16:36Z"
    },
    "limitations": ["Weather is sampled only at the listed locations. Values drawn between them are estimates."],
    "attributions": [{ "text": "Weather data by Open-Meteo.com", "url": "https://open-meteo.com/" }]
  }
}
```

- `hours` has 49 entries, for offsets 0 to 48. Every weather and risk list also has 49 values, in the same order.
- `geometry` is the sampled location, rounded to 0.01 degrees. `forecast_grid_position` is the weather model's grid point that supplied the values. It is `null` when no forecast was loaded.
- Locations shared by several routes appear once, with all their route and checkpoint IDs.
- Missing measurements are `null`. If wind, rain or snowfall is missing, the risk is the highest known level when that is Moderate or higher, and `unknown` otherwise. Gusts do not affect the risk. `issues` explains the gaps at that location.
- Weather failures return 200 with lower `coverage_percent`.

Status codes: 200, 400, 413, 415, 429.

## Error codes

| Status | Code | Cause |
|---|---|---|
| 400 | Field names | Invalid input |
| 400 | `parse_error` | Malformed JSON |
| 400 | `location_not_routable` | A location is not near a road for trucks |
| 400 | `location_outside_supported_area` | The point is not on land in a supported country |
| 400 | `outside_supported_area` | Every route leaves the country of the trip |
| 400 | `invalid_timeline_token` | The token was changed or is not valid |
| 400 | `expired_timeline_token` | The token is too old; plan the trip again |
| 404 | `route_not_found` | No truck route exists |
| 404 | `not_found` | Unknown URL |
| 405 | `method_not_allowed` | Wrong HTTP method |
| 413 | `request_too_large` | The body is over 256 KB |
| 415 | `unsupported_media_type` | The body is not JSON |
| 429 | `throttled` | Too many requests from this client |
| 429 | `too_many_concurrent_requests` | Too many trips are being planned |
| 500 | `internal_server_error` | Unexpected failure |
| 502 | `invalid_route_geometry` | No route had a usable shape |
| 502 | `external_service_error` | A provider rejected the request or sent an invalid response |
| 503 | `external_service_unavailable` | A provider is down or rate limited |
| 504 | `external_service_timeout` | A provider was too slow |

Provider error messages and internal details are never returned.
