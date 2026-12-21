# Deployment

The backend has not been deployed. This document lists what is needed first, and what has not been tested.

## Before you deploy

**Do not deploy publicly until the provider terms are confirmed.**

| Provider | Position |
|---|---|
| TomTom | **Not confirmed.** Its [FAQ](https://docs.tomtom.com/platform/documentation/status-and-support/faqs) says APIs can be used in commercial applications during the free evaluation. An archived copy of the terms limits accounts without a Subscription Plan to internal evaluation. Read the [current terms](https://docs.tomtom.com/legal/terms-and-conditions) or ask TomTom |
| Open-Meteo | The free API is for [non-commercial use](https://open-meteo.com/en/terms) only, so no advertising or subscriptions |
| Geoapify | The free plan can be used in production within its limits, according to its [pricing page](https://www.geoapify.com/pricing/). Its terms mention some limitations |
| Photon | [Fair use](https://photon.komoot.io/); heavy use is slowed down, and availability is not guaranteed |
| Valhalla public server | Its maintainers do not offer it for production services |

**Set `ROUTING_FALLBACK_ENABLED=False` in production**, unless you run your own Valhalla server or have permission to use another one. Consider `GEOCODING_FALLBACK_ENABLED=False` as well if you expect real traffic.

Clients must show every credit in `attributions`. TomTom routing results must not be cached on the server; the backend does not cache them.

## Production settings

| Variable | Value |
|---|---|
| `DEBUG` | `False` |
| `SECRET_KEY` | A long random value used only in production |
| `ALLOWED_HOSTS` | Your real host names |
| `TOMTOM_APP_ID`, `TOMTOM_API_KEY` | Production credentials |
| `GEOCODING_API_URL`, `GEOAPIFY_API_KEY` | As in development, with a production key |
| `HTTPS_ONLY` | `True` |
| `HSTS_SECONDS` | `0` at first; see below |
| `TRUSTED_PROXY_COUNT` | The number of proxies you control |
| `ROUTING_FALLBACK_ENABLED` | `False` |

All variables are described in [SETUP_GUIDE.md](SETUP_GUIDE.md#environment-variables).

Store secrets in the hosting platform's secret settings, not in the repository. Changing `SECRET_KEY` makes existing timeline tokens invalid, so users have to plan their trip again.

Check the settings with:

```bash
python manage.py check --deploy
```

With production-like settings this gives no errors, and two warnings about including subdomains and preloading in HSTS. Those choices depend on the final domain.

## HTTPS and proxies

- `HTTPS_ONLY=True` redirects HTTP requests and marks cookies as secure.
- Turn on `HSTS_SECONDS` only after HTTPS works, starting with a small value. Browsers remember it, so mistakes are hard to undo.
- If a proxy handles HTTPS, set `TRUSTED_PROXY_COUNT`. The backend then trusts `X-Forwarded-Proto` to detect HTTPS and `X-Forwarded-For` for client addresses.
- The proxy must overwrite `X-Forwarded-Proto` from clients. The server must not be reachable without going through the proxy.
- A wrong proxy count lets clients avoid rate limits, or makes all users share one limit.

## Application server

`runserver` is for development only. The entry points are:

| Type | Path |
|---|---|
| WSGI | `config.wsgi:application` |
| ASGI | `config.asgi:application` |

The code is synchronous, so a WSGI server with threads is the natural choice. No production server is in `requirements.txt`; one has to be chosen and tested.

- Run it from the `Backend` folder.
- Set its request timeout above 60 seconds, because a trip can take that long. The proxy needs the same.
- Use more threads than `TRIP_PLANNING_MAX_CONCURRENT_REQUESTS`, so that health checks are answered while trips are planned.
- Start with one process. See [below](#several-server-processes).

## Database and static files

The API does not use the database. SQLite is configured for Django's built-in apps, and `python manage.py migrate` creates the tables.

`STATIC_ROOT` is not set, and only Django's admin has static files. Admin is available at `/admin/` but the project does not use it. Remove the route or block it before deploying.

## Logging

Logs are written to the console, so the hosting platform can collect them. Every line has a request ID, which clients receive in `X-Request-ID`. Bodies, query strings and credentials are not logged.

## Health checks

Use `GET /api/v1/health/`. It has no rate limit and does not contact the providers, so it shows only that the application is running.

- The host name used by the health check must be in `ALLOWED_HOSTS`.
- With `HTTPS_ONLY=True`, a plain HTTP check gets a 301 redirect. Use HTTPS, or let the proxy send `X-Forwarded-Proto: https`.

## Several server processes

By default, each process has its own memory.

| | Default | With `REDIS_URL` |
|---|---|---|
| Client rate limits | Per process | Shared, but simultaneous requests can slightly exceed them |
| Forecast cache | Per process | Shared |
| Weather quota | Per process | Shared, counted in fixed periods |
| Trips planned at the same time | Per process | Per process |
| Requests a second to TomTom and Geoapify | Per process | Per process |

Two processes therefore allow up to twice the limits, and a restart resets them. There are three options:

1. Run one process with several threads. This is the simplest option.
2. Divide the limits by the number of processes.
3. Set `REDIS_URL` and install the `redis` package.

**Redis has not been tested with a real server.** The application refuses to start if `REDIS_URL` is set without the package. The shared quota counts fixed minutes, hours and days, so usage can briefly reach twice a limit where two periods meet.

Daily and monthly quotas of TomTom and Geoapify are not tracked. Watch them in the provider dashboards.

## Not yet done or tested

- Provider terms for a public application
- CORS, needed when the frontend runs on another domain
- A production server, several processes, Redis, or a real HTTPS proxy
- Load testing

## Checklist

1. Confirm the provider terms.
2. Choose and test an application server.
3. Set the production variables and run `check --deploy`.
4. Block or remove `/admin/`.
5. Set the proxy and server timeouts above 60 seconds.
6. Set up CORS for the frontend's domain.
7. Check the health endpoint, one trip and its timeline.
8. Check that the frontend shows all credits.
9. Turn on HSTS.
