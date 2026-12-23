# Risk and Recommendation

This document explains how HaulVeyra turns routes and forecasts into a recommendation.

**Required** marks a rule set by the project requirements. **Our decision** marks a choice made where the requirements were silent. The results compare forecasts; they do not guarantee safe travel.

## Route options

Three route options are required. TomTom is asked for three, but some of its suggestions can be almost identical.

A route is removed if it leaves the country of the trip, or if at least 80% of it follows a route already in the list.

If fewer than three remain, the backend asks TomTom for routes that pass through up to four areas, on both sides of the fastest route. These are real truck routes with the same vehicle limits. One is used only if it also takes at most 1.5 times as long as the fastest route and does not drive out and back along the same road. This search stops after 10 seconds.

Some trips have no third route. Miami to Key West follows one main road, so only one route is returned, with an explanation. Routes are never invented or repeated.

The extra search is not used with the Valhalla fallback.

## Checkpoints

| Rule | Source |
|---|---|
| A checkpoint every 10, 25 or 50 miles | Required |
| 25 miles by default | Our decision |
| The origin and destination are always checkpoints | Our decision |
| No regular checkpoint within 0.1 mile of the destination | Our decision |

Distance is measured point by point along the route shape, then scaled so the total matches the distance given by the provider. The position of a checkpoint is interpolated between the two nearest points of the shape.

### Arrival times

The arrival time is the departure time plus the travel time to that checkpoint. `timing_method` shows how it was found:

| Value | Meaning |
|---|---|
| `provider` | The provider gave the time at this place |
| `interpolated` | Calculated between two times given by the provider |
| `estimated` | Calculated from average speed, because detailed times were missing |

Mandatory driver rest breaks are not included.

## Choosing the forecast

Each checkpoint uses the forecast for its own arrival time (required). Forecasts are hourly and in UTC.

Wind is a value at a point in time. Rain, snowfall and gusts cover the hour before their timestamp, so the value for 14:00-15:00 is stored under 15:00.

Example: a truck arrives at 14:20 UTC.

| Measurement | Period used | Forecast timestamp |
|---|---|---|
| Sustained wind (mph) | Nearest hour | 14:00 |
| Gusts (mph) | Highest from 14:00 to 15:00 | 15:00 |
| Rain, including showers (in/hr) | Total from 14:00 to 15:00 | 15:00 |
| Snowfall (in/hr) | Total from 14:00 to 15:00 | 15:00 |

At 14:30 or later, the nearest wind hour is 15:00. An arrival at exactly 14:00 uses the hour that is starting.

Missing, negative or invalid values are treated as missing, never as zero. Gusts are shown for information and do not affect the risk (our decision).

## Risk levels

The levels and their limits are required.

| Condition | Low | Moderate | High | Severe | No Travel |
|---|---|---|---|---|---|
| Sustained wind (mph) | below 25 | 25 to below 35 | 35 to below 45 | 45 to below 55 | 55 or more |
| Rain (in/hr) | below 0.10 | 0.10 to below 0.25 | 0.25 to below 0.50 | 0.50 to 1.00 | above 1.00 |
| Snowfall (in/hr) | below 0.5 | 0.5 to below 1.0 | 1.0 to below 2.0 | 2.0 to 3.0 | above 3.0 |

Our decisions at the boundaries:

- Each level starts at its lower limit. Wind of 34.9 mph is Moderate and 35 mph is High. Rain of exactly 0.25 in/hr is High.
- Exactly 1.00 in/hr of rain, or 3.0 in/hr of snowfall, is Severe. No Travel starts above those values.

### Cargo weight rules

Strong wind is a bigger risk for heavier loads. These rules are required and use **cargo weight only**, not the total weight of the truck.

| Wind | Cargo | Result |
|---|---|---|
| 35 to below 45 mph | over 40,000 lb | Severe instead of High |
| 45 to below 55 mph | over 30,000 lb | No Travel instead of Severe |
| 55 mph or more | any | No Travel |

"Over" is strict. With 45 mph wind, 30,000 lb is Severe and 30,001 lb is No Travel. Cargo weight does not change rain or snow risk.

### Checkpoint risk

The risk of a checkpoint is the highest of its wind, rain and snow levels (our decision).

| Weather | Cargo | Wind | Rain | Snow | Checkpoint |
|---|---|---|---|---|---|
| 36 mph, 0.12 in/hr rain | 35,000 lb | High | Moderate | Low | High |
| 36 mph, 0.12 in/hr rain | 42,000 lb | Severe | Moderate | Low | Severe |

### Unknown risk

A missing measurement is never treated as Low.

- If the known values are all Low, or nothing is known, the checkpoint is `unknown`.
- If a known value is Moderate or higher, that level is shown. The checkpoint still counts as incomplete.

## Comparing routes

### Miles at each level

The risk at a checkpoint applies to the road up to the next checkpoint (our decision). Miles are used instead of the number of checkpoints, so the interval and length of a route do not distort the comparison.

`hazardous_miles` is the distance at High, Severe or No Travel.

### Average risk

The requirements do not define this value. We score the levels Low 0, Moderate 1, High 2, Severe 3 and No Travel 4, and weight them by miles:

```text
average risk = sum of (score x miles) / miles with known risk
```

### Ranking

This order is required, and it is strict:

1. Fewest Severe miles
2. Fewest High miles
3. Lowest average risk
4. Shortest travel time

A later value is used only when all earlier ones are equal. There is no combined score. The ranking uses the route summary, where the miles at each level are rounded to one decimal place and the average risk to three. Travel times are compared in seconds, as given by the routing provider. The explanation shows seconds only when both times round to the same minute. If everything is equal, the shorter route wins, and after that the provider's order is kept (our decision).

### Example

Checkpoints are 50 miles apart. All weather is known.

| Checkpoint (mile) | 0 | 50 | 100 | 150 | 200 | End |
|---|---|---|---|---|---|---|
| Route A, 200 miles | Low | High | Moderate | Low | - | Low |
| Route B, 220 miles | Low | Moderate | Moderate | Moderate | Low | Low |

| | Route A | Route B |
|---|---|---|
| Severe miles | 0 | 0 |
| High miles | 50 | 0 |
| Average risk | (2 x 50 + 1 x 50) / 200 = 0.75 | (1 x 150) / 220 = 0.682 |
| Travel time | 3 h 20 min | 3 h 40 min |

Severe miles are equal, so High miles decide. Route B is recommended although it takes longer.

If both routes had the same Severe miles, High miles and average risk, the faster one would be recommended.

## Which routes can be recommended

These safety rules are our decision. They are applied before the ranking.

| Eligibility | Meaning | Can be recommended |
|---|---|---|
| `eligible` | Complete weather and no No Travel conditions | Yes |
| `incomplete_weather` | Some weather is missing | No |
| `no_travel` | At least one checkpoint has No Travel conditions | No |

Eligible routes always rank above the others, followed by routes with incomplete weather and then No Travel routes. `exclusion_reasons` explains why a route is excluded.

### Outcomes

| Outcome | When |
|---|---|
| `recommended` | At least one route is eligible |
| `insufficient_weather_data` | No route is eligible, and at least one could not be fully checked |
| `do_not_travel` | Every route was checked and has No Travel conditions |

### Provisional recommendations

A recommendation is provisional when another route has incomplete weather or could not be analysed. That route might be better once its data arrives.

This happens on long trips with 10-mile checkpoints, which can need more locations than one minute's weather quota. In a live test from Seattle to Miami, `route-1` was provisional. After about a minute, with all weather loaded, `route-3` was recommended.

A route that already has No Travel conditions does not make the result provisional, because more data cannot make it eligible.

## Where to find the code

| Topic | File in `Backend/src/apps/` |
|---|---|
| Thresholds and cargo rules | `risk/policy.py` |
| Checkpoint risk | `risk/services/risk_engine.py` |
| Checkpoints and arrival times | `checkpoints/services/` |
| Forecast selection | `weather/services/forecast_selection.py` |
| Miles, average and eligibility | `route_analysis/services/route_summary.py` |
| Ranking and recommendation | `route_analysis/services/route_ranking.py`, `route_comparison.py` |
| Extra route search | `routing/services/waypoint_alternatives.py` |
