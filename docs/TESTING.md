# Testing

Last checked on 2026-12-23, with Python 3.13 and Node.js on Windows.

**Backend**

| Check | Result |
|---|---|
| `python manage.py test` | 324 tests, all passing |
| `python manage.py check` | No issues |
| `python manage.py makemigrations --check --dry-run` | No changes detected |

**Frontend**

| Check | Result |
|---|---|
| `npm test` | 263 tests, all passing. See [Dates and time limits](#dates-and-time-limits) |
| `npm run typecheck`, `npm run lint`, `npm run format:check` | No issues |
| `npm run build` | Passes, with a warning that the separate map file is larger than 500 KB |
| `npm audit` | No known vulnerabilities |

Code coverage has not been measured.

## Running the tests

For the frontend, run `npm test` in the `Frontend` folder. It needs no backend, network or environment file.

For the backend, from the `Backend` folder, with the virtual environment active and the [environment variables](SETUP_GUIDE.md#environment-variables) set:

```bash
python manage.py test                                    # everything
python manage.py test src.apps.risk                      # one app
python manage.py test src.common                         # shared code
python manage.py test src.apps.risk.tests.test_risk_engine   # one file
```

The tests need no network, database or real API keys. The required variables can hold any valid values.

## Backend tests

Each app keeps its tests in a `tests/` folder. `factories.py` files build test data and fake providers.

| Location | Tests | What they cover |
|---|---|---|
| `src/apps/checkpoints` | 16 | Intervals, positions, arrival times, invalid shapes |
| `src/apps/geocoding` | 49 | Search by country, order of results, nearby results, match labels, house numbers, address of a point, fallback, provider responses, API |
| `src/apps/health` | 3 | Health endpoint |
| `src/apps/risk` | 14 | Thresholds, cargo rules, missing values |
| `src/apps/route_analysis` | 26 | Miles, average risk, ranking, recommendation |
| `src/apps/routing` | 46 | Providers, countries, distinct routes, extra route search, credit text, API |
| `src/apps/trip_planning` | 39 | Whole workflow, timeline, token, API |
| `src/apps/weather` | 34 | Forecast selection, cache, quota, provider responses |
| `src/common` | 86 | HTTP client, errors, limits, logging, time limit, units |
| `config` | 11 | Environment and cache settings |

### Unit tests

Test one class or function, such as the risk engine or checkpoint generator.

### Integration tests

`test_trip_planning_service.py` runs the real routing, checkpoint, weather, risk and ranking code together. The `*_api.py` tests send HTTP requests through Django, including middleware, validation and serializers. Only the external providers are replaced.

### Provider tests

The TomTom, Valhalla, Geoapify, Photon and Open-Meteo tests use sample payloads. They check the parameters we send, how responses are converted, and that malformed responses are rejected.

## Where important behaviour is tested

| Behaviour | Test file |
|---|---|
| Limits of each wind, rain and snow level, with values just below them | `risk/tests/test_risk_engine.py` |
| Exactly 30,000 and 40,000 lb, and just above | `risk/tests/test_risk_engine.py` |
| Each ranking step wins over the steps after it; travel time is compared in seconds | `route_analysis/tests/test_route_comparison.py` |
| Incomplete, provisional and missing recommendations | `route_analysis/tests/test_route_comparison.py` |
| Offsets 0 to 48, missing hours, shared locations, no repeated weather requests | `trip_planning/tests/test_weather_timeline_*.py` |
| Changed, expired and foreign tokens | `trip_planning/tests/test_weather_timeline_api.py` |
| Client limits, `Retry-After`, proxy headers, simultaneous requests | `common/tests/test_throttling.py` |
| Maximum number of trips at once | `common/tests/test_concurrency_limiter.py`, `trip_planning/tests/test_trip_planning_service.py` |
| Weather quota with simultaneous trips | `weather/tests/test_weather_service.py` |
| Compressed and uncompressed responses | `trip_planning/tests/test_trips_api.py` |
| Timeouts, retries, rate limits and invalid provider responses | `common/tests/test_http_client.py` |
| Secrets kept out of logs and errors | `common/tests/test_logging.py`, `test_http_client.py` |
| Supported countries, trips across a border | `routing/tests/test_routes_api.py`, `test_routing_service.py` |
| Chosen point kept apart from its nearest address; points at sea or in another country | `geocoding/tests/test_geocoding_service.py`, `test_reverse_api.py` |
| Invalid input, oversized bodies and unknown URLs | `routing/tests/test_routes_api.py`, `common/tests/test_request_errors.py` |

Paths are relative to `src/apps/` or `src/`.

## Frontend tests

The tests use Vitest and React Testing Library, and act like a user: they type, click and read the page. API responses are simulated. The map library is replaced by a simple stand-in, because the test environment has no WebGL.

| Location in `Frontend/src/` | Tests | What they cover |
|---|---|---|
| `features/trip-planner` | 75 | Form, validation, search by country, match labels, coordinates, units, time zones, planning errors |
| `features/map` | 54 | Route decoding, map data, weather shading, selection, choosing points, dragging markers, device position, map failures |
| `lib` | 48 | API client, errors, unit conversions and formatting |
| `features/weather` | 25 | Slider, playback, missing hours, one request for each trip |
| `features/routes` | 17 | Comparison, recommendation and checkpoint details |
| `config` | 15 | Environment and risk levels |
| `components` | 21 | Layout, phone sheet, themes and shared components |
| `app`, `features/connection` | 8 | Request retries and backend status |

### Dates and time limits

- `src/test/setup.ts` sets the date to 2026-12-21 for every test, so results do not depend on the day they run. The full suite also passes with the system date moved 400 days ahead.
- Some tests of the whole application are slow on a busy computer and used to fail on timing. They now have up to 20 seconds, and 5 seconds for an element to appear.

## Browser checks

Run by hand on 2026-12-21 with the production build in Chrome, unless another browser is named.

| Check | Result |
|---|---|
| Nine sizes from 360 x 800 to 1920 x 1080, in both themes | No sideways scrolling and no text below the contrast limit |
| Layout at 125%, 150% and 200% zoom | Usable. The map is small at 200% |
| No WebGL, map tiles blocked, timeline errors 429 and 503 | A clear message, and the routes stay visible |
| Firefox | Trip, map, shading and slider displayed correctly |
| WebKit, the engine of Safari | Page and controls work, and the map is drawn correctly inside its canvas. The test browser for Windows shows a blank map after a resize, also on a page without HaulVeyra code. **Check in real Safari** |

### Speed

A Seattle-Miami trip with 1,050 checkpoints, on a laptop with Intel UHD graphics. Times are for one frame; 16.7 ms is 60 frames a second.

| Action | Typical | 95% within |
|---|---|---|
| Slider, playback, pan, zoom | 16.7 ms | 17.3 ms |
| Slider, with the processor slowed 4 times | 83 ms | 200 ms |
| Pan and zoom, slowed 4 times | 17 ms | 117 ms |

Moving the slider sends no requests. Memory stayed at about 43 MB after ten repeated trips.

## Live tests

### Through the web application

| Trip | Cargo and interval | Result |
|---|---|---|
| Chicago-Denver | 42,000 lb, 50 mi | 3 routes, complete weather, recommendation, full timeline |
| Detroit-Buffalo | 20,000 lb, 10 mi | 3 routes and a recommendation |
| Miami-Key West | 35,000 lb, 25 mi | 1 route, with a warning that there are no others |
| Seattle-Miami, a live response saved earlier and replayed | 42,000 lb, 10 mi | 3 routes, but the weather quota ran out: provisional recommendation, 60% timeline coverage |

The trips below were sent directly to the API.

These were run by hand on 2026-12-21 against a local development server and the real providers. They are not part of the test suite. Each value is one run, so times will vary.

### India and choosing locations

Run on 2026-12-22 with TomTom truck routing and Open-Meteo. Every trip had complete weather and a full timeline.

| Trip | Routes | Recommended route |
|---|---|---|
| Bhubaneswar-Puri | 3 | 35.3 mi, 1.4 h |
| Bhubaneswar-Berhampur (Brahmapur) | 2 | 108.2 mi, 3.3 h |
| Cuttack-Bhubaneswar | 2 | 18.5 mi, 0.8 h |
| Hyderabad-Bengaluru | 3 | 356.1 mi, 12.7 h |
| Gachibowli-Vijayawada | 3 | 194.4 mi, 6.1 h |
| 20.2961, 85.8245 to 19.8135, 85.8312 | 3 | 40.4 mi, 1.7 h |
| Chicago-Denver | 3 | 1,012.1 mi, 14.5 h |
| Detroit-Buffalo | 2 | 362.1 mi, 5.3 h |

| Case | Result |
|---|---|
| Bhubaneswar to Chicago | 400, both ends must be in the same country |
| Point in the Bay of Bengal, Dhaka or Toronto | 400 `location_outside_supported_area` |
| Destination 10 km off the coast | 400 `location_not_routable` |
| A larger truck between Mumbai and Pune | A longer route, so some limits are in the map data |
| A larger truck between Bhubaneswar and Puri | The same route, so the data is not complete |

In Chrome, at desktop, tablet and phone sizes: choosing by search, coordinates, map click, map button and simulated device position; dragging a marker; and switching units. One marker drag sent one address request and no route request. Switching units sent none.

Known gaps in the location data: a few industrial estates are missing, some railway stations are listed only under the name of their city, and "Berhampur" lists a small town before the city, which is named Brahmapur.

### Location search ranking

Run on 2026-12-22 with 32 recorded Geoapify searches in India and the United States, compared before and after the ranking change.

| Case | Before | After |
|---|---|---|
| Full street address in Gachibowli, searched near Gachibowli | A building 8 km away first | A building 2 km away first |
| "Gachi" near Hyderabad | Villages in West Bengal and Tripura first | Gachibowli first |
| "Manchesar Industrial Estate" near Bhubaneswar | Estates in other states first | The Mancheswar result first |
| "Denver" near Chicago | Denver, Colorado first | Unchanged |
| "99999 Whitehead St, Key West" | Shown as an exact address | Marked partial; the house number is reported as not found |

Still not solved, because the provider does not return the place: Puri in Odisha when searching near Hyderabad, and the main railway stations of Hyderabad and Bhubaneswar.

### Trips

| Trip | Interval | Routes | Time | Compressed size |
|---|---|---|---|---|
| Chicago-Indianapolis | 10 / 25 / 50 mi | 3 | 1.8 / 1.5 / 1.4 s | 29 / 26 / 25 KB |
| Chicago-Denver, weather not cached | 10 mi | 3 | 4.7 s | 119 KB |
| Chicago-Denver, weather cached | 10 mi | 3 | 3.2 s | 119 KB |
| Chicago-Denver | 25 / 50 mi | 3 | 3.5 / 3.3 s | 107 / 102 KB |
| Seattle-Miami | 25 / 50 mi | 3 | 10.4 / 10.9 s | 364 / 351 KB |
| Seattle-Miami, earlier build | 10 mi | 3 | 9.2-11.9 s | 393-404 KB |
| Detroit-Buffalo, with extra route search | 25 mi | 3 | 6.7 s | 53 KB |
| Minneapolis-Fargo, with extra route search | 25 mi | 3 | 2.8 s | 22 KB |
| Miami-Key West, with extra route search | 25 mi | 1 | 6.2 s | 10 KB |

- Routing takes most of the time, and its results cannot be cached.
- Four Chicago-Indianapolis trips sent together finished in 2.1 seconds.
- A timeline with 388 locations took 0.1 seconds from cached forecasts and was 81 KB compressed.

### Failures

| Situation | Result |
|---|---|
| Rejected TomTom key | 502 |
| Routing timeout, fallback off | 504 |
| Routing provider unreachable, fallback off | 503 |
| Weather timeout or provider unreachable | 200, routes with unknown risk and no recommendation |
| Weather quota used up | 200, provisional or no recommendation; complete when sent again about a minute later |
| Sixth trip in a minute | 429 |
| Second trip when only one is allowed at a time | 429 |
| `HTTPS_ONLY=True` | HTTP is redirected; the HSTS header is sent when the proxy header says HTTPS |

### Measured improvements

| Change | Before | After |
|---|---|---|
| Compression, Chicago-Denver at 10 miles | 511 KB | 120 KB |
| Weather call after 6 idle seconds, with longer connection reuse | 542-1,006 ms | 141-146 ms |
| Risk check for a timeline of about 1,020 locations (synthetic data) | 376 ms | 79 ms |

With synthetic data, a trip of 1,023 checkpoints used at most 7 MB of additional memory.

### Repeating a live test

Plan a trip in the web application, or start the server and follow [Testing with Postman](SETUP_GUIDE.md#testing-with-postman). Live tests use your provider quotas, so keep them few. A Seattle-Miami trip at 10 miles needs about 960 weather locations, and the free limit is 600 a minute.

## Not tested

- Redis with a real server. The settings and quota logic are tested with an in-memory cache.
- Several server processes
- The hosted application beyond its health check and one Chicago-Indianapolis trip
- Linux and macOS
- Safari, real phones and tablets, and screen readers
- A real GPS position. The device position was simulated
- Sustained load
- A complete live trip on the Valhalla fallback. Only its route request was tried live, for Chicago-Indianapolis and Chicago-Denver.

Mocked tests cannot show that a provider has changed its API. Run a live test after changing provider code or before a release.
