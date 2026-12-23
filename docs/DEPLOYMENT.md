# Deployment

HaulVeyra runs as a public demonstration on free plans. This document describes that deployment, the production settings, and what is still open before wider use.

## Current deployment

Checked on 2026-12-23.

| Part | Where | Details |
|---|---|---|
| Frontend | Vercel, [frontend-eight-jet-50.vercel.app](https://frontend-eight-jet-50.vercel.app) | Static build of `Frontend` |
| API | Render, `haulveyra.onrender.com` | Django, served by gunicorn |
| Connection | `Frontend/vercel.json` | Vercel passes `/api/` requests to Render, so the browser uses one origin and CORS is not needed |

- The free Render service sleeps when unused. The first request after a pause can take about a minute.
- If the API address changes, update `Frontend/vercel.json` and deploy the frontend again.
- The build and start commands and the environment variables are set in the Render dashboard, not in this repository. `gunicorn` is not in `requirements.txt`, so the Render build has to install it.
- `/admin/` can be reached publicly on the Render address and shows the Django login page. The project does not use it; see [Database and static files](#database-and-static-files).

## Provider terms

**Confirm these terms before using the application beyond a demonstration.** The TomTom question below is still open.

| Provider | Position |
|---|---|
| TomTom | **A public application appears to need a Subscription Plan.** The [terms](https://docs.tomtom.com/legal/terms-and-conditions) of 1 December 2026 allow free access for "Evaluation Use" only, which they define as internal evaluation and testing (clause 2.2). Use in an application for end users needs an accepted Subscription Plan (2.1) and an end user agreement (12). The [FAQ](https://docs.tomtom.com/platform/documentation/status-and-support/faqs) says commercial applications are allowed "even as part of the free evaluation", which does not match. Ask TomTom before wider use |
| Open-Meteo | The free API is for [non-commercial use](https://open-meteo.com/en/terms) only, so no advertising or subscriptions. Credit is required. Limits are 600 calls a minute, 5,000 an hour, 10,000 a day and 300,000 a month |
| OpenFreeMap | [Public and commercial use](https://openfreemap.org/) is allowed without request limits. Credit is required. There is no availability guarantee, and the service [may stop without notice](https://openfreemap.org/tos/) |
| Geoapify | The free plan can be used in production within its limits, according to its [pricing page](https://www.geoapify.com/pricing/). Its terms mention some limitations |
| Photon | [Fair use](https://photon.komoot.io/); heavy use is slowed down, and availability is not guaranteed |
| Valhalla public server | Its maintainers do not offer it for production services |

These terms were read on 2026-12-21 and can change. This is a summary, not legal advice.

**Set `ROUTING_FALLBACK_ENABLED=False` in production**, unless you run your own Valhalla server or have permission to use another one. Consider `GEOCODING_FALLBACK_ENABLED=False` as well if you expect real traffic.

Clients must show every credit in `attributions`; the web application does. TomTom's terms (11.4) allow its results to be cached only in clients, and only as long as the response headers permit. The backend does not cache them, and the web application keeps only the current trip, in memory.

The background map is not from TomTom. The terms that were read do not mention showing TomTom routes on another provider's map. Include this when asking TomTom.

## Frontend

The frontend is a set of static files. Build it from the `Frontend` folder:

```bash
npm ci
npm run build
```

The result is in `Frontend/dist`. Any static web server can serve it.

### One domain or two

| | Same domain (recommended) | Separate domains |
|---|---|---|
| How it works | The web server serves `dist` and sends `/api/` to the backend | The browser calls the API domain directly |
| `VITE_API_BASE_URL` | `/api/v1` | `https://api.example.com/api/v1` |
| CORS | Not needed | Required on the backend; **not set up yet** |

`VITE_API_BASE_URL` is read when the application is built, so build again after changing it. `BACKEND_PROXY_TARGET` is only for the local Vite servers and has no effect in production.

The current deployment uses one domain through Vercel. An example for nginx, which has not been tested:

```nginx
location /api/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 75s;
}

location / {
    root /srv/haulveyra/dist;
    try_files $uri /index.html;
}
```

For separate domains, allow only the frontend's exact origin, and expose `Retry-After` and `X-Request-ID`. See [FRONTEND_INTEGRATION.md](FRONTEND_INTEGRATION.md#cors).

### Web server settings

- Serve `.mjs` files as `text/javascript`. The map does not start with another type.
- Files in `assets/` have a hash in their name and can be cached for a year. Do not cache `index.html`.
- Turn on compression. It reduces the JavaScript by about 70%.
- With a Content Security Policy, allow `https://tiles.openfreemap.org` in `connect-src`, and `blob:` in `worker-src` and `img-src`. Test the policy before using it.

## Production settings

These are backend settings.

| Variable | Value |
|---|---|
| `DEBUG` | `False` |
| `SECRET_KEY` | A long random value used only in production |
| `ALLOWED_HOSTS` | Your real host names |
| `TOMTOM_APP_ID`, `TOMTOM_API_KEY` | Production credentials |
| `GEOCODING_API_URL`, `GEOAPIFY_API_KEY` | As in development, with a production key |
| `SUPPORTED_COUNTRY_CODES` | The countries you offer, such as `US,IN` |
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
- "Use my location" works only over HTTPS. If you set a `Permissions-Policy` header, allow `geolocation=(self)`.
- Coordinates are sent in the query string of `/geocoding/` requests. The backend does not log them, but most web servers do. Leave query strings out of their access logs.
- If a proxy handles HTTPS, set `TRUSTED_PROXY_COUNT`. The backend then trusts `X-Forwarded-Proto` to detect HTTPS and `X-Forwarded-For` for client addresses.
- The proxy must overwrite `X-Forwarded-Proto` from clients. The server must not be reachable without going through the proxy.
- A wrong proxy count lets clients avoid rate limits, or makes all users share one limit.

## Application server

`runserver` is for development only. The entry points are:

| Type | Path |
|---|---|
| WSGI | `config.wsgi:application` |
| ASGI | `config.asgi:application` |

The code is synchronous, so a WSGI server with threads is the natural choice. The current deployment uses gunicorn, which is not in `requirements.txt`.

- Run it from the `Backend` folder.
- Set its request timeout above 60 seconds, because a trip can take that long. The proxy needs the same.
- Use more threads than `TRIP_PLANNING_MAX_CONCURRENT_REQUESTS`, so that health checks are answered while trips are planned.
- Start with one process. See [below](#several-server-processes).

## Database and static files

The API does not use the database. SQLite is configured for Django's built-in apps, and `python manage.py migrate` creates the tables.

`STATIC_ROOT` is not set, and only Django's admin has static files. Admin is available at `/admin/` but the project does not use it. Remove the route or block it; it is still public in the current deployment.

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
- Blocking or removing `/admin/`
- CORS, needed only when the browser calls the API on another domain
- A Content Security Policy
- `TRUSTED_PROXY_COUNT` behind Vercel and Render, which the rate limits depend on. The Render address also answers directly, without going through Vercel
- Several server processes, or Redis
- Load testing

## Checklist

For a new deployment, or before wider use of the current one:

1. Confirm the provider terms, and choose a TomTom plan that covers public use.
2. Choose and test an application server.
3. Set the production variables and run `check --deploy`.
4. Block or remove `/admin/`.
5. Set the proxy and server timeouts above 60 seconds.
6. Build the frontend with the production `VITE_API_BASE_URL`.
7. Serve both parts from one domain, or set up CORS.
8. Check the health endpoint, one trip, its timeline and the map.
9. Check that the frontend shows all credits.
10. Turn on HSTS.
