# Testing

Last checked on 2026-12-21, with Python 3.13 on Windows.

| Check | Result |
|---|---|
| `python manage.py test` | 286 tests, all passing |
| `python manage.py check` | No issues |
| `python manage.py makemigrations --check --dry-run` | No changes detected |

Code coverage has not been measured.

## Running the tests

From the `Backend` folder, with the virtual environment active and the [environment variables](SETUP_GUIDE.md#environment-variables) set:

```bash
python manage.py test                                    # everything
python manage.py test src.apps.risk                      # one app
python manage.py test src.common                         # shared code
python manage.py test src.apps.risk.tests.test_risk_engine   # one file
```

The tests need no network, database or real API keys. The required variables can hold any valid values.

## Organisation

Each app keeps its tests in a `tests/` folder. `factories.py` files build test data and fake providers.

| Location | Tests | What they cover |
|---|---|---|
| `src/apps/checkpoints` | 16 | Intervals, positions, arrival times, invalid shapes |
| `src/apps/geocoding` | 18 | Search, fallback, provider responses, API |
| `src/apps/health` | 3 | Health endpoint |
| `src/apps/risk` | 14 | Thresholds, cargo rules, missing values |
| `src/apps/route_analysis` | 25 | Miles, average risk, ranking, recommendation |
| `src/apps/routing` | 41 | Providers, distinct routes, extra route search, credit text, API |
| `src/apps/trip_planning` | 39 | Whole workflow, timeline, token, API |
| `src/apps/weather` | 34 | Forecast selection, cache, quota, provider responses |
| `src/common` | 86 | HTTP client, errors, limits, logging, time limit, units |
| `config` | 10 | Environment and cache settings |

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
| Each ranking step wins over the steps after it | `route_analysis/tests/test_route_comparison.py` |
| Incomplete, provisional and missing recommendations | `route_analysis/tests/test_route_comparison.py` |
| Offsets 0 to 48, missing hours, shared locations, no repeated weather requests | `trip_planning/tests/test_weather_timeline_*.py` |
| Changed, expired and foreign tokens | `trip_planning/tests/test_weather_timeline_api.py` |
| Client limits, `Retry-After`, proxy headers, simultaneous requests | `common/tests/test_throttling.py` |
| Maximum number of trips at once | `common/tests/test_concurrency_limiter.py`, `trip_planning/tests/test_trip_planning_service.py` |
| Weather quota with simultaneous trips | `weather/tests/test_weather_service.py` |
| Compressed and uncompressed responses | `trip_planning/tests/test_trips_api.py` |
| Timeouts, retries, rate limits and invalid provider responses | `common/tests/test_http_client.py` |
| Secrets kept out of logs and errors | `common/tests/test_logging.py`, `test_http_client.py` |
| Invalid input, oversized bodies and unknown URLs | `routing/tests/test_routes_api.py`, `common/tests/test_request_errors.py` |

Paths are relative to `src/apps/` or `src/`.

## Live tests

These were run by hand on 2026-12-21 against a local development server and the real providers. They are not part of the test suite. Each value is one run, so times will vary.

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

Start the server, then follow [Testing with Postman](SETUP_GUIDE.md#testing-with-postman). Live tests use your provider quotas, so keep them few. A Seattle-Miami trip at 10 miles needs about 960 weather locations, and the free limit is 600 a minute.

## Not tested

- Redis with a real server. The settings and quota logic are tested with an in-memory cache.
- Several server processes
- A production WSGI or ASGI server
- A real reverse proxy or TLS certificate
- Linux and macOS
- Sustained load
- A complete live trip on the Valhalla fallback. Only its route request was tried live, for Chicago-Indianapolis and Chicago-Denver.

Mocked tests cannot show that a provider has changed its API. Run a live test after changing provider code or before a release.
