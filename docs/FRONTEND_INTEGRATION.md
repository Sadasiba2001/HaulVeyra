# Frontend Integration

This guide explains how a React and TypeScript client uses the HaulVeyra backend. The web application in [`Frontend/`](../Frontend/README.md) follows it.

The full contract is in [BACKEND_API.md](BACKEND_API.md). This guide explains how to use it.

## API configuration

| Item | Value |
|---|---|
| Local Django backend | `http://127.0.0.1:8001` |
| Local Vite frontend | `http://localhost:5174` by default, with `/api/` forwarded to Django |
| Prefix | `/api/v1/` |
| Header for POST requests | `Content-Type: application/json` |
| Authentication | None |

- The web application reads the base URL from `VITE_API_BASE_URL`. The default is `/api/v1`, on the same origin.
- Always include the trailing slash. Without it, POST requests fail.
- Provider API keys stay on the backend. The frontend never needs the TomTom routing or Geoapify key.

### CORS

**CORS is not set up.** A browser will block requests from another origin. `django-cors-headers` is listed in `requirements.txt`, but it is not enabled.

The web application does not need it when both parts share one origin:

- **During development**, the Vite server forwards `/api` to `BACKEND_PROXY_TARGET`.
- **In production**, let the web server send `/api` to the backend. The current deployment does this with `Frontend/vercel.json`.
- **For separate domains**, set `VITE_API_BASE_URL` to the full API address, and enable CORS on the backend for the frontend's exact origin. Also expose the `Retry-After` and `X-Request-ID` headers, because browsers hide them from scripts by default.

### Timeouts

| Request | Client timeout |
|---|---|
| Autocomplete | 15 seconds |
| Trip planning | 65 seconds |
| Timeline | 65 seconds |

The backend stops planning after 60 seconds, so a slightly longer client timeout lets its error message arrive. These are the values the web application uses.

### Errors

Every backend error has `success: false`, a `message` that can be shown to the user, and `errors`. There are two kinds of `errors`:

- `{ "code": "..." }` for general errors
- Field names with lists of messages for validation errors, nested like the request

Check whether `errors.code` is a string to tell them apart. Use the code in your logic, not the message, because messages can change. Also handle a network failure or a response that is not JSON, for example from a proxy.

Show or log `X-Request-ID` with unexpected errors. It identifies the request in the server logs.

## User input

### Origin and destination

1. Wait until the user has typed 3 characters and paused for about 300 ms.
2. Call `GET /geocoding/autocomplete/?query=...&country=...`, with `near_latitude` and `near_longitude` if the other end is known. Cancel the previous request, so that old results do not replace new ones.
3. Show `name`, then the district, state and country, so that places with the same name can be told apart. `type` can choose an icon.
   - Mark results whose `match` is `partial`, so that a similar place is not taken for the one typed.
   - If `missing_house_number` is set, say that the house number was not found and offer to choose the point on the map.
4. When the user picks a result, store the whole location. Clear it if they edit the text.

The limit is 60 requests a minute. It is shared by search and address lookup. Only selected locations can be submitted, because the trip request needs coordinates. Most text fields can be `null`.

**Points on the map, dragged markers, typed coordinates and the device position** use `GET /geocoding/reverse/`:

- Call it once, after the click or drag has ended.
- Keep the coordinates in `location`. They are the chosen point. `nearest_address` only shows how far away the address is.
- On 400 `location_outside_supported_area`, keep the previous location and explain why.
- Do not send typed coordinates to the search.
- Both ends must be in the same country. The backend rejects other trips.

### Departure time

The backend needs a time with a UTC offset, from now to 10 days ahead.

A browser date and time field has no time zone. Treat the value as local time **at the origin**, using the `timezone` of the selected location:

| Step | Example |
|---|---|
| User enters | `2026-12-22T08:00` |
| Origin time zone | `America/Chicago` |
| Send | `2026-12-22T08:00:00-06:00` |

- Do not use `new Date(value)` for this. It uses the time zone of the browser.
- Use a library that supports named time zones, so that daylight saving time is handled.
- If `timezone` is `null`, ask the user to choose one from the country of the origin.

Responses are in UTC. Convert them for display and always show the time zone, because a trip can cross several.

### Cargo weight and interval

- `cargo_weight_lb` is the cargo only, from 0 to 100,000. Label it clearly, because the wind rules depend on it. Convert kilograms to pounds before sending.
- `checkpoint_interval_miles` is 10, 25 or 50. The default is 25.
- Truck size, weight and axles are optional. If the form leaves them out, the backend uses its defaults and returns them in `trip.truck`.

## Request sequence

```mermaid
sequenceDiagram
    participant U as User
    participant F as Frontend
    participant B as Backend
    U->>F: Types an origin or destination
    F->>B: GET geocoding/autocomplete
    B-->>F: Locations
    U->>F: Submits the form
    F->>B: POST trips/plan
    B-->>F: Routes, risk, recommendation, timeline token
    F->>B: POST weather/timeline, once
    B-->>F: 49 hours of weather
    U->>F: Moves the slider
    F->>F: Reads the stored hour
```

Use `POST /trips/plan/` for every trip. It returns routes, checkpoints, weather, risk and the recommendation from one calculation. `POST /routing/routes/` is only for showing routes without weather. Calling both makes the same routing request twice, and the results may differ.

Show the trip as soon as it arrives, then load the timeline.

Submit from the form's submit handler, not from a React effect. In development, Strict Mode runs effects twice, and only 5 trips a minute are allowed.

## Map

### Route lines

`geometry.encoded_polyline` is an encoded polyline, not GeoJSON. Decode it with `geometry.precision`: 5 for TomTom, 6 for Valhalla. A fixed precision puts the route in the wrong place.

| Data | Coordinate order |
|---|---|
| Encoded polyline deltas | latitude first, then longitude |
| Output of [`decodePolyline`](../Frontend/src/features/map/utils/polyline.ts) | `[longitude, latitude]`, ready for MapLibre |
| Checkpoints | `latitude` and `longitude` fields |
| GeoJSON and the timeline `corridor` | longitude, latitude |

### Routes

- `routes` is sorted by rank. Use `id` as the key, not the position: `route-2` can be first.
- `recommendation.route_id` is the recommended route, or `null`.
- Route IDs belong to one response. After planning again, `route-1` can be a different road.
- Use `distance_miles`, `duration_seconds`, `arrival_time` and `risk_summary` for the route cards.
- Show `recommendation_reason` on each route.

### Checkpoints

Each checkpoint has a position, `arrival_time`, `weather` and `risk`. The weather is the forecast for the time of arrival.

- Colour the marker with `risk.overall_risk`, and show `risk.reasons`.
- A checkpoint's risk applies to the road up to the next checkpoint.
- `risk_summary.hazardous_sections` lists the High, Severe and No Travel parts, with their start and end miles and times.
- `is_raised_by_cargo_weight` shows that the cargo made the wind risk higher.
- For long trips with 10-mile checkpoints, show fewer markers when zoomed out. One trip can have about 1,000.

### Risk levels

| Value | Label |
|---|---|
| `low` | Low |
| `moderate` | Moderate |
| `high` | High |
| `severe` | Severe |
| `no_travel` | No Travel |
| `unknown` | Unknown |

Give `unknown` its own neutral style, never the Low colour. Use text or icons as well as colour.

### Attribution

Show every entry of `attributions` from the trip and timeline responses, with its link, on or next to the map. Show the autocomplete credits near the search results. The map tiles need their own credit.

## Weather heatmap

Use `corridor` from `POST /weather/timeline/`. It is a GeoJSON `FeatureCollection` of points along the routes. In each feature, these lists have 49 values, one for each hour:

| Property | Unit |
|---|---|
| `wind_speed_mph` | mph |
| `wind_gust_mph` | mph |
| `rain_in_per_hour` | inches per hour |
| `snowfall_in_per_hour` | inches per hour |
| `risk_levels` | Risk level for this trip's cargo |

**Missing data.** Leave a missing measurement (`null`) unshaded on its weather layer. For the risk layer, use `risk_levels[n]` from the API. A known hazard can still be Moderate or higher when another measurement is missing. For example, 50 mph wind with 20,000 lb of cargo gives Severe risk even when rain data is missing. See [how incomplete forecasts are handled](RISK_AND_RECOMMENDATION.md#unknown-risk). Check `issues` and `hours[n].coverage_percent` for data gaps.

**Overlapping routes.** Locations shared by several routes appear once, and `route_ids` lists the routes. Draw each feature once, even when several routes are visible. To show only one route, filter by `route_ids`.

**Avoid density heatmaps.** Many map libraries have a heatmap layer that adds nearby points together. It would show more intense weather where checkpoints are close or routes run side by side. Colour each point by its own value instead, for example with blurred circles. If you blend points, use an average or the highest value, not a sum.

**Between the points.** Weather is known only at the points. Label any colour between them as an estimate, and keep it close to the routes.

## Forecast slider

Send the token from the trip response:

```json
{ "timeline_token": "..." }
```

- The slider goes from 0 to 48. Offset 0 is the departure time, not the current time.
- For offset `n`, use `hours[n]` and position `n` in each list.
- `hours[n].time` is the time to display.
- Hours are already matched to the forecast. The client does not select or interpolate anything.

**One request is enough.** The response contains all 49 hours, so moving the slider must not call the API. Store the response with its `timeline_token`, and request a new one only for a new trip. The limit is 20 requests a minute.

If `coverage_percent` is below 100, the same token can be sent again after about a minute to fill in missing weather. Do this at most a few times, or let the user choose.

The token is valid for 24 hours. If the backend returns `expired_timeline_token` or `invalid_timeline_token`, plan the trip again.

### Timeline and departure time are different

| | Slider | New departure time |
|---|---|---|
| Question | What is the weather along the routes at hour `n`? | What happens if I leave later? |
| Action | Read stored data | Call `POST /trips/plan/` again |
| Arrival times, ranking, recommendation | Do not change | Can change |

Every point on the slider shows the same moment. It is not the weather when the truck arrives there. Keep checkpoint details based on arrival weather, and label both clearly, for example "Weather at arrival" and "Weather at 6:00 PM along the routes".

## State

| State | Contents | Notes |
|---|---|---|
| Trip input | Form values | Keep them after an error |
| Selected locations | Origin and destination, from any way of choosing them | Cleared when the text is edited |
| Trip plan | The last trip response | Replaced as a whole |
| Selected route | A route ID | Starts as `recommendation.route_id`, or the first route if `null` |
| Selected checkpoint | A checkpoint ID | Cleared with a new plan |
| Timeline | The timeline response | Stored with its token |
| Slider position | 0 to 48 | Reset with a new plan |
| Loading | One flag each for search, planning and timeline | |
| Errors | One for each request | A timeline error must not hide the trip |

Do not store the available routes, recommended route or checkpoints separately. Read them from the trip plan, so they cannot get out of step.

When the form or a marker changes after planning, mark the shown result as out of date. Do not plan again until the user asks.

## Special cases

| Case | How to recognise it | What to do |
|---|---|---|
| Fewer than three routes | `routes.length < requested_route_count` | Show the routes and `warnings`; do not repeat routes |
| No route | 404 `route_not_found` | Ask for other locations |
| Location not near a road | 400 `location_not_routable` | Ask for a nearby address |
| Trip outside one country | 400 `outside_supported_area` | Ask for places connected inside one country |
| No recommendation | `outcome: "insufficient_weather_data"` | Show the routes and explanation; highlight none |
| Do not travel | `outcome: "do_not_travel"` | Show a clear warning; suggest another departure time |
| One No Travel route | `eligibility: "no_travel"` | Show it as not recommended |
| Unknown risk | `overall_risk: "unknown"` | Neutral style, and explain `weather.issue` |
| Partial weather | `analysis_status: "partial"` | Show `weather_completeness_percent` for each route |
| Provisional | `is_provisional: true` | Show `provisional_reason` beside the recommendation, and offer to check again |
| Weather quota used up | Issue `quota_exhausted` | Offer to retry after a minute, or use a longer interval |
| Route not analysed | `failed_routes` is not empty | Mention it; show the other routes |
| Provider failure | 502, 503 or 504 | Keep the form and offer to try again |
| Too many requests | 429 | Wait for `Retry-After` seconds; do not retry in a loop |
| Token expired | 400 `expired_timeline_token` | Plan again |

**Long requests.** Short trips take 1-3 seconds and cross-country trips about 10, up to a limit of 60. Show progress and disable the submit button. Cancelling in the browser does not stop the work on the server, so do not cancel and resend quickly.

**Large responses.** A cross-country trip is about 400 KB compressed and 1.6 MB as JSON. Keep it out of `localStorage`, decode each route once, and avoid rendering all checkpoints in a long list.

**Safety text.** Show `limitations`. Never describe a route as safe; say that it has the lowest forecast risk of the routes compared.

## In the web application

| Topic | Location in `Frontend/src/` |
|---|---|
| HTTP client and errors | `lib/api/` |
| Requests | `api/` folder of each feature |
| Types | `types/` |
| Route lines and map data | `features/map/utils/` |
| Weather shading | `features/map/layers/` |
| Reading one hour of the timeline | `features/weather/utils/` |
| Countries | `config/countries.ts` |
| Unit conversions | `lib/units.ts` |
| Choosing and applying a location | `features/trip-planner/hooks/use-location-selection.ts` |
| Selected route, checkpoint and hour | `stores/` |

## TypeScript types

```typescript
export type RiskLevel = 'low' | 'moderate' | 'high' | 'severe' | 'no_travel' | 'unknown';
export type Hazard = 'wind' | 'rain' | 'snow';
export type CheckpointInterval = 10 | 25 | 50;
export type WeatherIssue =
  | 'missing_values'
  | 'outside_forecast_range'
  | 'provider_unavailable'
  | 'quota_exhausted'
  | 'time_limit_reached';

export interface ApiSuccess<T> {
  success: true;
  message: string;
  data: T;
}

export interface ValidationErrors {
  [field: string]: string[] | ValidationErrors;
}

export interface ApiError {
  success: false;
  message: string;
  errors: { code: string } | ValidationErrors;
}

export interface Attribution {
  text: string;
  url: string;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface ForecastFreshness {
  oldest_retrieved_at: string;
  newest_retrieved_at: string;
}

// GET /geocoding/autocomplete/

export type LocationType =
  | 'address' | 'airport' | 'area' | 'city' | 'district' | 'industrial'
  | 'place' | 'postcode' | 'state' | 'station' | 'street';

export interface Location extends Coordinates {
  name: string | null;
  formatted_address: string;
  city: string | null;
  district: string | null;
  state: string | null;
  postcode: string | null;
  country: string | null;
  country_code: string | null;
  timezone: string | null;
  type: LocationType;
  match?: 'full' | 'partial' | null;
}

export interface LocationSearchResult {
  provider: 'geoapify' | 'photon';
  locations: Location[];
  missing_house_number: string | null;
  attributions: Attribution[];
}

// GET /geocoding/reverse/

export interface ReverseGeocodingResult {
  provider: 'geoapify' | 'photon';
  location: Location;
  nearest_address: (Coordinates & { distance_meters: number }) | null;
  attributions: Attribution[];
}

// POST /trips/plan/

export interface TripRequest {
  origin: Coordinates;
  destination: Coordinates;
  departure_time: string;
  cargo_weight_lb: number;
  checkpoint_interval_miles?: CheckpointInterval;
  empty_truck_weight_lb?: number;
  truck_height_ft?: number;
  truck_width_ft?: number;
  truck_length_ft?: number;
  axle_count?: number;
  axle_weight_lb?: number;
}

export interface TruckProfile {
  cargo_weight_lb: number;
  empty_weight_lb: number;
  total_weight_lb: number;
  height_ft: number;
  width_ft: number;
  length_ft: number;
  axle_count: number;
  axle_weight_lb: number;
}

export interface TripSummary {
  origin: Coordinates;
  destination: Coordinates;
  departure_time: string;
  checkpoint_interval_miles: CheckpointInterval;
  cargo_weight_category: 'up_to_30000_lb' | 'over_30000_lb' | 'over_40000_lb';
  truck: TruckProfile;
}

export interface RouteGeometry {
  encoded_polyline: string;
  precision: number;
}

export interface ArrivalWeather {
  status: 'available' | 'partial' | 'unavailable';
  issue: WeatherIssue | null;
  wind_speed_mph: number | null;
  wind_gust_mph: number | null;
  rain_in_per_hour: number | null;
  snowfall_in_per_hour: number | null;
  wind_forecast_time: string | null;
  precipitation_period_start: string | null;
  precipitation_period_end: string | null;
  retrieved_at: string | null;
}

export interface HazardAssessment {
  hazard: Hazard;
  risk_level: RiskLevel;
  is_raised_by_cargo_weight: boolean;
}

export interface CheckpointRisk {
  overall_risk: RiskLevel;
  hazards: HazardAssessment[];
  primary_hazards: Hazard[];
  reasons: string[];
  weather_completeness_percent: number;
}

export interface Checkpoint extends Coordinates {
  id: string;
  sequence: number;
  distance_miles: number;
  arrival_time: string;
  elapsed_seconds: number;
  timing_method: 'provider' | 'interpolated' | 'estimated';
  weather: ArrivalWeather;
  risk: CheckpointRisk;
}

export interface RiskExposure {
  risk_level: RiskLevel;
  checkpoint_count: number;
  miles: number;
}

export interface HazardousSection {
  risk_level: 'high' | 'severe' | 'no_travel';
  hazards: Hazard[];
  start_checkpoint_id: string;
  end_checkpoint_id: string;
  start_mile: number;
  end_mile: number;
  length_miles: number;
  start_time: string;
  end_time: string;
}

export interface ExclusionReason {
  code: 'no_travel_conditions' | WeatherIssue;
  message: string;
  checkpoint_count: number;
}

export interface RouteRiskSummary {
  overall_risk: RiskLevel;
  eligibility: 'eligible' | 'incomplete_weather' | 'no_travel';
  exclusion_reasons: ExclusionReason[];
  average_risk_score: number | null;
  hazardous_miles: number;
  hazardous_distance_percent: number;
  primary_hazards: Hazard[];
  risk_distribution: RiskExposure[];
  hazardous_sections: HazardousSection[];
  weather_completeness_percent: number;
  incomplete_weather_miles: number;
}

export interface RankedRoute {
  id: string;
  rank: number;
  is_recommended: boolean;
  recommendation_reason: string;
  distance_miles: number;
  duration_seconds: number;
  departure_time: string;
  arrival_time: string;
  geometry: RouteGeometry;
  risk_summary: RouteRiskSummary;
  checkpoints: Checkpoint[];
}

export interface Recommendation {
  outcome: 'recommended' | 'insufficient_weather_data' | 'do_not_travel';
  route_id: string | null;
  is_provisional: boolean;
  provisional_reason: string | null;
  explanation: string;
}

export interface FailedRoute {
  route_id: string;
  code: string;
  reason: string;
}

export interface TripPlan {
  trip: TripSummary;
  routing_provider: 'tomtom' | 'valhalla';
  weather_provider: string;
  requested_route_count: number;
  analysis_status: 'complete' | 'partial';
  forecast_freshness: ForecastFreshness | null;
  recommendation: Recommendation;
  routes: RankedRoute[];
  failed_routes: FailedRoute[];
  warnings: string[];
  limitations: string[];
  attributions: Attribution[];
  timeline_token: string;
}

// POST /weather/timeline/

export interface TimelineRequest {
  timeline_token: string;
}

export interface TimelineHour {
  offset_hours: number;
  time: string;
  wind_forecast_time: string;
  precipitation_period_start: string;
  precipitation_period_end: string;
  coverage_percent: number;
}

// Longitude first, as in GeoJSON.
export type Position = [longitude: number, latitude: number];

export interface CorridorProperties {
  route_ids: string[];
  checkpoint_ids: string[];
  forecast_grid_position: Position | null;
  issues: WeatherIssue[];
  wind_speed_mph: (number | null)[];
  wind_gust_mph: (number | null)[];
  rain_in_per_hour: (number | null)[];
  snowfall_in_per_hour: (number | null)[];
  risk_levels: RiskLevel[];
}

export interface CorridorFeature {
  type: 'Feature';
  id: string;
  geometry: { type: 'Point'; coordinates: Position };
  properties: CorridorProperties;
}

export interface TimelineTrip {
  departure_time: string;
  cargo_weight_lb: number;
  checkpoint_interval_miles: CheckpointInterval;
}

export interface WeatherTimeline {
  trip: TimelineTrip;
  weather_provider: string;
  hours: TimelineHour[];
  corridor: { type: 'FeatureCollection'; features: CorridorFeature[] };
  coverage_percent: number;
  forecast_freshness: ForecastFreshness | null;
  limitations: string[];
  attributions: Attribution[];
}
```
