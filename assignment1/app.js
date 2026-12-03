// TALAA: three REST APIs, two providers, and no API keys or frameworks.
'use strict';

const $ = (id) => document.getElementById(id);
const state = { city: null, searchController: null, loadController: null, searchVersion: 0, loadVersion: 0 };
const aliases = { 'الخليل': 'Hebron', 'رام الله': 'Ramallah', 'نابلس': 'Nablus', 'القدس': 'Jerusalem', 'بيت لحم': 'Bethlehem' };

// URLSearchParams safely encodes spaces, Arabic text, and query parameters.
function apiUrl(base, parameters) {
  return `${base}?${new URLSearchParams(parameters)}`;
}

// A network success is different from an HTTP success: fetch does not throw on 400/500.
async function fetchJSON(url, signal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function weatherInfo(code) {
  if (code === 0) return { text: 'Clear sky', icon: '☀' };
  if ([1, 2].includes(code)) return { text: 'Partly cloudy', icon: '⛅' };
  if (code === 3) return { text: 'Cloudy', icon: '☁' };
  if ([45, 48].includes(code)) return { text: 'Fog', icon: '🌫' };
  if ([71, 73, 75, 77, 85, 86].includes(code)) return { text: 'Snow', icon: '❄' };
  if ([95, 96, 99].includes(code)) return { text: 'Thunderstorms', icon: '⛈' };
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return { text: 'Rain or light rain', icon: '🌧' };
  return { text: 'Weather not available', icon: '◌' };
}

// These are our own simple planning rules, not a recommendation returned by an API.
function getAdvice(current, rain) {
  const severe = [56, 57, 65, 66, 67, 71, 73, 75, 77, 82, 85, 86, 95, 96, 99];
  if (severe.includes(current.weather_code) || current.wind_speed_10m >= 40 || current.temperature_2m >= 38 || current.temperature_2m <= 0) {
    return { level: 'bad', title: 'Choose an indoor plan', text: 'The weather is not good for an outdoor trip. Choose an indoor place and check the weather again later.' };
  }
  if (rain >= 50 || [51, 53, 55, 61, 63, 80, 81].includes(current.weather_code)) {
    return { level: 'caution', title: 'Take an umbrella', text: 'It is raining now, or rain is possible today. Take an umbrella and have a backup plan.' };
  }
  if (current.temperature_2m < 15 || current.wind_speed_10m >= 25) {
    return { level: 'caution', title: 'Take a jacket', text: 'It is cold or windy. A short walk with a jacket may be a good choice.' };
  }
  if (current.temperature_2m > 30) {
    return { level: 'caution', title: 'Find shade and take water', text: 'It is hot. Stay in the shade, take water, and avoid long walks at noon.' };
  }
  return { level: '', title: 'Good weather to go out', text: 'The weather looks good based on our simple rules. A short walk could be a nice idea!' };
}

function number(value, suffix = '') {
  return Number.isFinite(value) ? `${Math.round(value)}${suffix}` : 'Not available';
}

// Search API: city name -> possible cities with coordinates.
async function searchCities(query, quick = false) {
  const version = ++state.searchVersion;
  state.searchController?.abort();
  const controller = new AbortController();
  state.searchController = controller;
  const timeout = setTimeout(() => controller.abort(), 15000);
  $('search-message').textContent = 'Looking for your city…';
  $('search-results').hidden = true;
  $('search-button').disabled = true;
  try {
    const name = aliases[query.trim()] || query.trim();
    const url = apiUrl('https://geocoding-api.open-meteo.com/v1/search', { name, count: 8, language: 'en', format: 'json' });
    const data = await fetchJSON(url, controller.signal);
    if (version !== state.searchVersion) return;
    const cities = data.results || [];
    if (!cities.length) {
      $('search-message').textContent = 'No cities found. Check the name or try a nearby city.';
      return;
    }
    if (quick) {
      const city = cities.find((item) => item.country_code === 'PS') || cities[0];
      $('search-message').textContent = '';
      await loadCity(city);
    } else {
      $('search-message').textContent = 'Choose your city from the results:';
      renderSearchResults(cities);
    }
  } catch (error) {
    if (version !== state.searchVersion) return;
    $('search-message').textContent = error.name === 'AbortError' ? 'The search took too long. Please try again.' : 'We could not search for cities. Check your internet and try again.';
    if (!$('dashboard').hidden) return;
    $('load-message').textContent = 'Search for a city or use a quick pick to try again.';
  } finally {
    clearTimeout(timeout);
    if (version === state.searchVersion) $('search-button').disabled = false;
  }
}

function renderSearchResults(cities) {
  $('search-results').replaceChildren();
  cities.forEach((city) => {
    const button = document.createElement('button');
    button.type = 'button';
    const title = document.createElement('strong');
    title.textContent = city.name;
    const detail = document.createElement('small');
    detail.textContent = [city.admin1, city.country || city.country_code].filter(Boolean).join(' · ');
    button.append(title, detail);
    button.addEventListener('click', () => {
      $('search-results').hidden = true;
      $('search-message').textContent = '';
      loadCity(city);
    });
    $('search-results').append(button);
  });
  $('search-results').hidden = false;
}

// Coordinates from API 1 become query parameters for APIs 2 and 3.
async function loadCity(city) {
  const version = ++state.loadVersion;
  state.loadController?.abort();
  const controller = new AbortController();
  state.loadController = controller;
  const timeout = setTimeout(() => controller.abort(), 18000);
  document.body.setAttribute('aria-busy', 'true');
  $('refresh-button').disabled = true;
  $('load-message').className = 'load-message';
  $('load-message').textContent = `Loading weather and sun times for ${city.name}…`;
  // Hide the previous city so a failed request cannot make old data look current.
  $('dashboard').hidden = true;
  const timezone = city.timezone || 'UTC';
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const weatherUrl = apiUrl('https://api.open-meteo.com/v1/forecast', {
    latitude: city.latitude, longitude: city.longitude,
    current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max',
    timezone, forecast_days: 3,
  });
  const sunUrl = apiUrl('https://api.sunrise-sunset.org/json', { lat: city.latitude, lng: city.longitude, date, formatted: 0 });
  try {
    // Independent requests run together. A sun-service failure does not discard weather.
    const [weatherResult, sunResult] = await Promise.allSettled([
      fetchJSON(weatherUrl, controller.signal), fetchJSON(sunUrl, controller.signal),
    ]);
    if (version !== state.loadVersion) return;
    if (weatherResult.status === 'rejected') throw weatherResult.reason;
    const weather = weatherResult.value;
    if (!weather.current || !weather.daily?.time?.length) throw new Error('Invalid weather response');
    state.city = city;
    renderWeather(city, weather);
    const sun = sunResult.status === 'fulfilled' && sunResult.value.status === 'OK' ? sunResult.value.results : null;
    renderSun(sun, timezone);
    $('dashboard').hidden = false;
    $('load-message').textContent = '';
    document.querySelectorAll('[data-city]').forEach((button) => button.classList.toggle('active', button.dataset.city === aliases[city.name] || button.dataset.city === city.name));
  } catch (error) {
    if (version !== state.loadVersion) return;
    $('load-message').className = 'load-message error';
    $('load-message').textContent = error.name === 'AbortError' ? 'The request took too long. Choose a city to try again.' : 'We could not load the weather. Check your internet and choose a city to try again.';
  } finally {
    clearTimeout(timeout);
    if (version === state.loadVersion) {
      document.body.setAttribute('aria-busy', 'false');
      $('refresh-button').disabled = false;
    }
  }
}

function renderWeather(city, data) {
  const current = data.current;
  const daily = data.daily;
  const info = weatherInfo(current.weather_code);
  const timezone = data.timezone || city.timezone || 'UTC';
  $('location-name').textContent = city.name;
  const coordinates = `${Math.abs(city.latitude).toFixed(2)}° ${city.latitude < 0 ? 'S' : 'N'} / ${Math.abs(city.longitude).toFixed(2)}° ${city.longitude < 0 ? 'W' : 'E'}`;
  $('location-detail').textContent = [city.admin1, city.country || city.country_code, coordinates].filter(Boolean).join(' · ');
  $('updated-at').textContent = new Intl.DateTimeFormat('en', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(new Date());
  $('temperature').textContent = number(current.temperature_2m);
  $('weather-symbol').textContent = current.is_day === 0 && current.weather_code <= 2 ? '☾' : info.icon;
  $('weather-description').textContent = info.text;
  $('feels-like').textContent = number(current.apparent_temperature, '°');
  $('wind').textContent = number(current.wind_speed_10m, ' km/h');
  $('humidity').textContent = number(current.relative_humidity_2m, '%');
  const rain = daily.precipitation_probability_max[0];
  $('rain-text').textContent = number(rain, '% highest chance today');
  const advice = getAdvice(current, rain);
  $('advice-badge').className = `advice-badge ${advice.level}`;
  $('advice-badge').textContent = advice.title;
  $('advice-text').textContent = advice.text;
  $('timezone-note').textContent = `All times use ${timezone}. The tip uses the weather now and the highest rain chance today, not the chance for a specific hour.`;
  $('forecast').replaceChildren();
  daily.time.forEach((date, index) => {
    const card = document.createElement('article');
    card.className = 'forecast-day';
    // API dates are date-only. UTC noon avoids changing the calendar day on the viewer's device.
    const day = new Date(`${date}T12:00:00Z`);
    const dayName = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(day);
    const dayDate = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(day);
    const forecastInfo = weatherInfo(daily.weather_code[index]);
    // Only locally controlled strings and numeric API values enter this template.
    card.innerHTML = `<div class="forecast-day-top"><div><h4>${dayName}</h4><small>${dayDate}</small></div><span aria-label="${forecastInfo.text}">${forecastInfo.icon}</span></div><div class="forecast-degrees"><span>${number(daily.temperature_2m_min[index])}°</span> ${number(daily.temperature_2m_max[index])}°</div><div class="forecast-meta"><span>${forecastInfo.text}</span><span>Rain ${number(daily.precipitation_probability_max[index], '%')}</span></div>`;
    $('forecast').append(card);
  });
}

function renderSun(sun, timezone) {
  const valid = sun && Number.isFinite(Date.parse(sun.sunrise)) && Number.isFinite(Date.parse(sun.sunset));
  if (!valid) {
    $('sunrise').textContent = 'Not available';
    $('sunset').textContent = 'Not available';
    $('sun-note').textContent = 'Sun times are not available right now. You can still check the weather. Press Refresh to try again.';
    return;
  }
  const formatter = new Intl.DateTimeFormat('en', { timeZone: timezone, hour: 'numeric', minute: '2-digit' });
  $('sunrise').textContent = formatter.format(new Date(sun.sunrise));
  $('sunset').textContent = formatter.format(new Date(sun.sunset));
  const remaining = Date.parse(sun.sunset) - Date.now();
  $('sun-note').textContent = remaining > 0 ? 'Going for a walk or taking photos? Plan to arrive before sunset.' : 'The sun has set today. These sunrise and sunset times are for today.';
}

$('search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const query = $('city-input').value.trim();
  if (query.length < 2) { $('search-message').textContent = 'Type at least two letters to search.'; return; }
  searchCities(query);
});
document.querySelectorAll('[data-city]').forEach((button) => button.addEventListener('click', () => {
  $('city-input').value = button.textContent;
  searchCities(button.dataset.city, true);
}));
$('refresh-button').addEventListener('click', () => { if (state.city) loadCity(state.city); });
searchCities('Hebron', true);
