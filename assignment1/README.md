# TALAA — Should I Go Out?

A small outing planner in simple English built for **Project 1: Consuming RESTful Web Service APIs**. Search for a city, see its current weather and three-day forecast, and check local sunrise/sunset times. A transparent rule-based recommendation helps the user plan an outing.

## Group members

Waseem Sisan - 1231241

Ibraheem Arab - 1230182

Fares Moreb - 1231854

## Run the project

No build step, framework, API key, npm packages, or database is needed. An internet connection is required for live API data.

1. Download or clone the repository.
2. Open the `assignment1` folder.
3. Serve this folder with VS Code **Live Server**, or Python:

   ```sh
   py -m http.server 5500 --bind 127.0.0.1
   ```

   On systems where Python is named `python` or `python3`, use that command instead of `py`.
4. Open <http://127.0.0.1:5500>.

Opening `index.html` directly may also work, but a local HTTP server is recommended for consistent browser behavior.

## Three APIs, two providers

| API | Provider | Endpoint | Purpose |
| --- | --- | --- | --- |
| Geocoding API | Open-Meteo | `https://geocoding-api.open-meteo.com/v1/search` | Convert a city name into candidate locations and coordinates |
| Forecast API | Open-Meteo | `https://api.open-meteo.com/v1/forecast` | Current weather and a three-day forecast |
| Sunrise/sunset API v1 | Sunrise-Sunset.org | `https://api.sunrise-sunset.org/json` | Sunrise and sunset for the selected city's local calendar date |

Geocoding and forecast are distinct APIs from the same provider. Sunrise-Sunset is a second, independent provider. All three are called directly from browser JavaScript using `fetch`, HTTP `GET`, and JSON responses.

### Example requests

**1. Search for Hebron**

```text
https://geocoding-api.open-meteo.com/v1/search?name=Hebron&count=8&language=en&format=json
```

The user selects a city from the results. Quick-city buttons prefer a matching result with `country_code=PS` when available. The chosen result supplies `latitude`, `longitude`, and `timezone` to the next requests.

**2. Get weather at Hebron's coordinates**

```text
https://api.open-meteo.com/v1/forecast?latitude=31.52935&longitude=35.0938&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FHebron&forecast_days=3
```

**3. Get sunrise and sunset**

```text
https://api.sunrise-sunset.org/json?lat=31.52935&lng=35.0938&date=2026-12-03&formatted=0
```

This is an example date. The app calculates today's date in the selected city's timezone. `formatted=0` returns ISO 8601 timestamps in UTC; `Intl.DateTimeFormat` displays them in the city's timezone.

## Data flow

```text
City name -> Geocoding API -> User-selected location
                                  |
                        latitude / longitude
                                  |
                    +-------------+-------------+
                    |                           |
              Forecast API              Sunrise-Sunset API
                    |                           |
              Weather + advice        Local sunrise and sunset
                    +-------------+-------------+
                                  |
                           English dashboard
```

The two coordinate-based requests run concurrently with `Promise.allSettled`. A sunrise-service failure leaves weather available and displays a clear unavailable message.

## REST and HTTP concepts demonstrated

- **Resources:** location-search results, a weather forecast for coordinates, and solar-event data for a location/date.
- **Base URL and path:** for example, `https://api.open-meteo.com` + `/v1/forecast`.
- **HTTP method:** `GET` retrieves data. This read-only app has no need for POST/PUT/DELETE.
- **Query parameters:** names, coordinates, selected fields, timezone, date, forecast length.
- **Representation:** the app consumes JSON; the response `Content-Type` indicates its format. REST does not require JSON, and an `Accept` header alone cannot make a provider support XML. Open-Meteo Geocoding also documents a protobuf representation selected with `format=protobuf`.
- **Stateless requests:** each request contains the location and other parameters it needs; there is no login/session in this app.
- **Status codes and errors:** check `response.ok` before reading JSON; handle timeout, unavailable API, and empty search results. Sunrise-Sunset additionally returns an application-level `status` field.
- **Client/server:** browser JavaScript is the client; public API providers are the servers. The project does not implement its own REST server.
- **CORS:** public providers must permit browser requests; the app does not bypass CORS or use a secret proxy.

## Recommendation rules

The recommendation is implemented locally in `getAdvice` in `app.js`; it is not AI or a recommendation provided by either API.

1. Severe weather codes, wind >= 40 km/h, temperature >= 38°C or <= 0°C: suggest an indoor outing.
2. Today's maximum precipitation probability >= 50%, or current rain/drizzle: suggest an umbrella and a backup plan.
3. Current temperature < 15°C or wind >= 25 km/h: suggest a jacket.
4. Current temperature > 30°C: suggest shade and water.
5. Otherwise: conditions fall within the project's chosen comfort thresholds.

These are simple demonstration thresholds, not a professional safety forecast. Today's maximum rain probability does not predict the exact time rain will occur. Sunrise/sunset display the current day even after sunset. No fabricated fallback weather is used.

## Files

- `index.html`: semantic, responsive English interface.
- `styles.css`: layout, colors, and mobile styles.
- `app.js`: API requests, state, rendering, and recommendation rules; commented by responsibility.
- `TALAA.postman_collection.json`: ready-to-import Postman requests and response tests.

## Demo and checks

Import the Postman collection. Run the search, weather, and sunrise requests and inspect the method, URL, Params, response headers, HTTP status, and JSON body. An intentionally invalid weather request demonstrates a `400` error. Request 6 repeats the city search with `format=protobuf`. Compare its binary body and `application/x-protobuf` Content-Type with the JSON response in request 1 to demonstrate different representations. The collection's example coordinates are fixed so every request can also be demonstrated independently.

In the app: choose a quick city, search for `Paris` and choose a result, search for an impossible name, refresh the data, and inspect the browser Network tab.

## Credits and documentation

- [Open-Meteo Forecast documentation](https://open-meteo.com/en/docs)
- [Open-Meteo Geocoding documentation](https://open-meteo.com/en/docs/geocoding-api) — location data based on GeoNames.
- [Sunrise-Sunset API documentation](https://sunrise-sunset.org/api) and [v1 documentation](https://sunrise-sunset.org/api/v1).
- Visible provider attribution is included in the app. These public APIs are used for an educational, non-commercial project.
