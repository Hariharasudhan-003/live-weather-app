/**
 * Automated Live Weather & City Info App (Web App)
 * Uses Open-Meteo free REST API (zero key needed) by default,
 * and optionally OpenWeatherMap when the user supplies an API key in Settings.
 */

const THEME_KEY = "skypulse_theme_v1";
const UNIT_KEY = "skypulse_unit_v1";
const SAVED_KEY = "skypulse_saved_cities_v1";
const OWM_KEY = "skypulse_owm_key_v1";
const LAST_CITY_KEY = "skypulse_last_city_v1";

const WMO_INFO = {
  0: ["Clear sky", "fa-sun"],
  1: ["Mainly clear", "fa-sun"],
  2: ["Partly cloudy", "fa-cloud-sun"],
  3: ["Overcast", "fa-cloud"],
  45: ["Foggy", "fa-smog"],
  48: ["Rime fog", "fa-smog"],
  51: ["Light drizzle", "fa-cloud-rain"],
  53: ["Moderate drizzle", "fa-cloud-rain"],
  55: ["Dense drizzle", "fa-cloud-showers-heavy"],
  61: ["Slight rain", "fa-cloud-rain"],
  63: ["Moderate rain", "fa-cloud-showers-heavy"],
  65: ["Heavy rain", "fa-cloud-showers-heavy"],
  71: ["Slight snow", "fa-snowflake"],
  73: ["Moderate snow", "fa-snowflake"],
  75: ["Heavy snow", "fa-snowflake"],
  80: ["Light showers", "fa-cloud-sun-rain"],
  81: ["Rain showers", "fa-cloud-showers-heavy"],
  82: ["Heavy showers", "fa-cloud-showers-heavy"],
  95: ["Thunderstorm", "fa-cloud-bolt"],
  96: ["Storm & hail", "fa-cloud-bolt"],
  99: ["Severe storm", "fa-cloud-bolt"],
};

function wmoMeta(code) {
  return WMO_INFO[code] || ["Partly cloudy", "fa-cloud-sun"];
}

function owmIconToFa(main) {
  const m = String(main || "").toLowerCase();
  if (m.includes("thunder")) return "fa-cloud-bolt";
  if (m.includes("drizzle") || m.includes("rain")) return "fa-cloud-rain";
  if (m.includes("snow")) return "fa-snowflake";
  if (m.includes("mist") || m.includes("fog") || m.includes("haze")) return "fa-smog";
  if (m.includes("cloud")) return "fa-cloud-sun";
  return "fa-sun";
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return map[ch];
  });
}

let unit = localStorage.getItem(UNIT_KEY) || "C";
let savedCities = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
let owmKey = localStorage.getItem(OWM_KEY) || "";
let currentData = null;
let suggestTimer = null;

function formatTemp(tempC, withUnit = true) {
  if (tempC === null || tempC === undefined || Number.isNaN(Number(tempC))) return "--";
  const val = unit === "F" ? (tempC * 9) / 5 + 32 : tempC;
  return `${Math.round(val)}°${withUnit ? "" : ""}`;
}

function formatWind(kmh) {
  if (kmh === null || kmh === undefined) return "--";
  if (unit === "F") return `${Math.round(kmh * 0.621371)} mph`;
  return `${Math.round(kmh)} km/h`;
}

function formatPopulation(pop) {
  if (!pop) return "—";
  if (pop >= 1_000_000) return `${(pop / 1_000_000).toFixed(2)}M`;
  if (pop >= 1_000) return `${(pop / 1_000).toFixed(1)}K`;
  return String(pop);
}

function weekdayLabel(dateStr, idx) {
  if (idx === 0) return "Today";
  const d = new Date(`${dateStr}T12:00:00`);
  return Number.isNaN(d.getTime()) ? dateStr : d.toLocaleDateString("en-US", { weekday: "short" });
}

/* DOM refs */
const el = {
  themeToggle: document.getElementById("theme-toggle"),
  themeIcon: document.getElementById("theme-icon"),
  unitToggle: document.getElementById("unit-toggle"),
  btnJsonInspector: document.getElementById("btn-json-inspector"),
  btnApiSettings: document.getElementById("btn-api-settings"),
  searchForm: document.getElementById("search-form"),
  cityInput: document.getElementById("city-input"),
  suggestionsList: document.getElementById("suggestions-list"),
  btnLocate: document.getElementById("btn-locate"),
  quickCities: document.getElementById("quick-cities"),
  savedCitiesRow: document.getElementById("saved-cities-row"),
  savedCitiesList: document.getElementById("saved-cities-list"),
  statusBanner: document.getElementById("status-banner"),
  statusIcon: document.getElementById("status-icon"),
  statusText: document.getElementById("status-text"),
  apiSourceBadge: document.getElementById("api-source-badge"),
  btnPinCity: document.getElementById("btn-pin-city"),
  pinIcon: document.getElementById("pin-icon"),
  pinText: document.getElementById("pin-text"),
  curCity: document.getElementById("cur-city"),
  curRegion: document.getElementById("cur-region"),
  curIcon: document.getElementById("cur-icon"),
  curTemp: document.getElementById("cur-temp"),
  curCondition: document.getElementById("cur-condition"),
  curFeels: document.getElementById("cur-feels"),
  curMinmax: document.getElementById("cur-minmax"),
  ciTime: document.getElementById("ci-time"),
  ciTz: document.getElementById("ci-tz"),
  ciCoords: document.getElementById("ci-coords"),
  ciPop: document.getElementById("ci-pop"),
  ciElev: document.getElementById("ci-elev"),
  ciUpdated: document.getElementById("ci-updated"),
  mHumidity: document.getElementById("m-humidity"),
  mWind: document.getElementById("m-wind"),
  mPressure: document.getElementById("m-pressure"),
  mClouds: document.getElementById("m-clouds"),
  mExtraLabel: document.getElementById("m-extra-label"),
  mExtra: document.getElementById("m-extra"),
  mSun: document.getElementById("m-sun"),
  hourlySubtitle: document.getElementById("hourly-subtitle"),
  sparklineSvg: document.getElementById("sparkline-svg"),
  hourlyStrip: document.getElementById("hourly-strip"),
  dailyDaysLabel: document.getElementById("daily-days-label"),
  dailyList: document.getElementById("daily-list"),
  jsonModal: document.getElementById("json-modal"),
  jsonViewer: document.getElementById("json-viewer"),
  btnCopyJson: document.getElementById("btn-copy-json"),
  apiModal: document.getElementById("api-modal"),
  apiForm: document.getElementById("api-form"),
  owmKeyInput: document.getElementById("owm-key-input"),
  btnResetApi: document.getElementById("btn-reset-api"),
  toastContainer: document.getElementById("toast-container"),
};

function showToast(msg, type = "info") {
  const t = document.createElement("div");
  t.className = `toast ${type}`;
  t.textContent = msg;
  el.toastContainer.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

function setStatus(message, isError = false, hide = false) {
  if (hide) {
    el.statusBanner.classList.add("hidden");
    return;
  }
  el.statusBanner.classList.remove("hidden");
  el.statusBanner.classList.toggle("error", isError);
  el.statusIcon.className = isError ? "fa-solid fa-circle-exclamation" : "fa-solid fa-spinner fa-spin";
  el.statusText.textContent = message;
}

/* Theme & Units */
function applyTheme(theme) {
  if (theme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
    el.themeIcon.className = "fa-solid fa-sun";
  } else {
    document.documentElement.removeAttribute("data-theme");
    el.themeIcon.className = "fa-solid fa-moon";
  }
  localStorage.setItem(THEME_KEY, theme);
}
applyTheme(localStorage.getItem(THEME_KEY) || "light");
el.themeToggle.addEventListener("click", () => {
  applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
});

function syncUnitUI() {
  [...el.unitToggle.querySelectorAll("span")].forEach((s) => {
    s.classList.toggle("active", s.dataset.unit === unit);
  });
}
syncUnitUI();
el.unitToggle.addEventListener("click", () => {
  unit = unit === "C" ? "F" : "C";
  localStorage.setItem(UNIT_KEY, unit);
  syncUnitUI();
  if (currentData) renderWeather(currentData);
});

/* Saved Cities */
function renderSavedCities() {
  if (!savedCities.length) {
    el.savedCitiesRow.classList.add("hidden");
    return;
  }
  el.savedCitiesRow.classList.remove("hidden");
  el.savedCitiesList.innerHTML = savedCities
    .map(
      (city) => `
        <button type="button" class="city-chip" data-saved-city="${escapeHtml(city)}">
          <span>${escapeHtml(city)}</span>
          <i class="fa-solid fa-xmark chip-remove" data-remove-city="${escapeHtml(city)}" title="Remove"></i>
        </button>
      `
    )
    .join("");
}
function syncPinButton() {
  if (!currentData) return;
  const pinned = savedCities.some((c) => c.toLowerCase() === currentData.city.toLowerCase());
  el.btnPinCity.classList.toggle("pinned", pinned);
  el.pinIcon.className = pinned ? "fa-solid fa-star" : "fa-regular fa-star";
  el.pinText.textContent = pinned ? "Saved" : "Save City";
}
el.btnPinCity.addEventListener("click", () => {
  if (!currentData) return;
  const idx = savedCities.findIndex((c) => c.toLowerCase() === currentData.city.toLowerCase());
  if (idx >= 0) {
    savedCities.splice(idx, 1);
    showToast(`Removed ${currentData.city} from saved cities.`);
  } else {
    savedCities.unshift(currentData.city);
    savedCities = savedCities.slice(0, 6);
    showToast(`Saved ${currentData.city}!`, "success");
  }
  localStorage.setItem(SAVED_KEY, JSON.stringify(savedCities));
  renderSavedCities();
  syncPinButton();
});
el.savedCitiesList.addEventListener("click", (e) => {
  const removeBtn = e.target.closest("[data-remove-city]");
  if (removeBtn) {
    e.stopPropagation();
    const name = removeBtn.dataset.removeCity;
    savedCities = savedCities.filter((c) => c !== name);
    localStorage.setItem(SAVED_KEY, JSON.stringify(savedCities));
    renderSavedCities();
    syncPinButton();
    return;
  }
  const chip = e.target.closest("[data-saved-city]");
  if (chip) loadCity(chip.dataset.savedCity);
});
renderSavedCities();

/* API Fetchers */
async function fetchOpenMeteoByCoords(lat, lon, meta = {}) {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,pressure_msl,cloud_cover` +
    `&hourly=temperature_2m,weather_code,precipitation_probability` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max` +
    `&timezone=auto&forecast_days=7`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error("Weather service returned an error.");
  const raw = await resp.json();

  const cur = raw.current;
  const [cond, icon] = wmoMeta(cur.weather_code);
  const nowStr = (cur.time || "").slice(0, 13);
  let startIdx = raw.hourly.time.findIndex((t) => t.startsWith(nowStr));
  if (startIdx < 0) startIdx = 0;

  const hourly = [];
  for (let i = startIdx; i < Math.min(startIdx + 12, raw.hourly.time.length); i += 1) {
    const [, hIcon] = wmoMeta(raw.hourly.weather_code[i]);
    hourly.push({
      time: raw.hourly.time[i].slice(11, 16),
      tempC: raw.hourly.temperature_2m[i],
      icon: hIcon,
      rainProb: raw.hourly.precipitation_probability[i] ?? 0,
    });
  }

  const daily = raw.daily.time.map((dateStr, i) => {
    const [dCond, dIcon] = wmoMeta(raw.daily.weather_code[i]);
    return {
      date: dateStr,
      condition: dCond,
      icon: dIcon,
      minC: raw.daily.temperature_2m_min[i],
      maxC: raw.daily.temperature_2m_max[i],
      rainProb: raw.daily.precipitation_probability_max[i] ?? 0,
    };
  });

  return {
    provider: "Open-Meteo Live",
    city: meta.name || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
    region: [meta.admin1, meta.country].filter(Boolean).join(", "),
    latitude: lat,
    longitude: lon,
    timezone: raw.timezone || "UTC",
    localTime: (cur.time || "").slice(11, 16) || "--:--",
    population: meta.population || null,
    elevationM: raw.elevation ?? null,
    tempC: cur.temperature_2m,
    feelsLikeC: cur.apparent_temperature,
    condition: cond,
    icon,
    humidity: cur.relative_humidity_2m,
    windKmh: cur.wind_speed_10m,
    pressure: cur.pressure_msl,
    clouds: cur.cloud_cover,
    extraLabel: "UV Index Max",
    extraValue: raw.daily.uv_index_max?.[0] !== undefined ? Number(raw.daily.uv_index_max[0]).toFixed(1) : "—",
    sunrise: raw.daily.sunrise?.[0]?.slice(11, 16) || "—",
    sunset: raw.daily.sunset?.[0]?.slice(11, 16) || "—",
    updatedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    hourly,
    daily,
    rawJson: raw,
  };
}

async function fetchOpenMeteoCity(cityName) {
  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    cityName
  )}&count=1&language=en&format=json`;
  const geoResp = await fetch(geoUrl);
  if (!geoResp.ok) throw new Error("Geocoding service failed.");
  const geo = await geoResp.json();
  if (!geo.results || !geo.results.length) {
    throw new Error(`City "${cityName}" not found.`);
  }
  const loc = geo.results[0];
  return fetchOpenMeteoByCoords(loc.latitude, loc.longitude, loc);
}

async function fetchOpenWeatherMap(cityName, apiKey) {
  const curResp = await fetch(
    `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(cityName)}&appid=${encodeURIComponent(
      apiKey
    )}&units=metric`
  );
  if (!curResp.ok) {
    throw new Error(curResp.status === 401 ? "Invalid OpenWeatherMap API key." : `City "${cityName}" not found.`);
  }
  const cur = await curResp.json();
  const fcResp = await fetch(
    `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(cityName)}&appid=${encodeURIComponent(
      apiKey
    )}&units=metric`
  );
  const fc = fcResp.ok ? await fcResp.json() : { list: [] };

  const tzOffset = cur.timezone || 0;
  const localTime = new Date(Date.now() + tzOffset * 1000).toISOString().slice(11, 16);
  const fmtSun = (ts) => (ts ? new Date((ts + tzOffset) * 1000).toISOString().slice(11, 16) : "—");

  const hourly = (fc.list || []).slice(0, 8).map((item) => ({
    time: item.dt_txt.slice(11, 16),
    tempC: item.main.temp,
    icon: owmIconToFa(item.weather?.[0]?.main),
    rainProb: Math.round((item.pop || 0) * 100),
  }));

  const byDay = {};
  (fc.list || []).forEach((item) => {
    const day = item.dt_txt.slice(0, 10);
    (byDay[day] = byDay[day] || []).push(item);
  });
  const daily = Object.keys(byDay)
    .sort()
    .slice(0, 5)
    .map((day) => {
      const items = byDay[day];
      const mid = items[Math.floor(items.length / 2)];
      return {
        date: day,
        condition: mid.weather?.[0]?.description || "Clear",
        icon: owmIconToFa(mid.weather?.[0]?.main),
        minC: Math.min(...items.map((x) => x.main.temp)),
        maxC: Math.max(...items.map((x) => x.main.temp)),
        rainProb: Math.round(Math.max(...items.map((x) => x.pop || 0)) * 100),
      };
    });

  return {
    provider: "OpenWeatherMap Live",
    city: cur.name,
    region: cur.sys?.country || "",
    latitude: cur.coord?.lat,
    longitude: cur.coord?.lon,
    timezone: `UTC${tzOffset >= 0 ? "+" : ""}${Math.round((tzOffset / 3600) * 10) / 10}`,
    localTime,
    population: fc.city?.population || null,
    elevationM: null,
    tempC: cur.main?.temp,
    feelsLikeC: cur.main?.feels_like,
    condition: (cur.weather?.[0]?.description || "").replace(/\b\w/g, (c) => c.toUpperCase()),
    icon: owmIconToFa(cur.weather?.[0]?.main),
    humidity: cur.main?.humidity,
    windKmh: Math.round((cur.wind?.speed || 0) * 3.6 * 10) / 10,
    pressure: cur.main?.pressure,
    clouds: cur.clouds?.all,
    extraLabel: "Visibility",
    extraValue: cur.visibility ? `${(cur.visibility / 1000).toFixed(1)} km` : "—",
    sunrise: fmtSun(cur.sys?.sunrise),
    sunset: fmtSun(cur.sys?.sunset),
    updatedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    hourly,
    daily,
    rawJson: { current: cur, forecast_sample: (fc.list || []).slice(0, 4) },
  };
}

/* Rendering */
function renderSparkline(hourly) {
  if (!hourly.length) {
    el.sparklineSvg.innerHTML = "";
    return;
  }
  const vals = hourly.map((h) => (unit === "F" ? (h.tempC * 9) / 5 + 32 : h.tempC));
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = Math.max(1, max - min);
  const w = 640;
  const h = 150;
  const padX = 26;
  const padTop = 28;
  const padBot = 24;

  const points = vals.map((v, i) => {
    const x = padX + (i / Math.max(1, vals.length - 1)) * (w - padX * 2);
    const y = padTop + (1 - (v - min) / span) * (h - padTop - padBot);
    return { x, y, v: Math.round(v) };
  });

  const linePath = points.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L${points[points.length - 1].x.toFixed(1)},${h - 8} L${points[0].x.toFixed(1)},${h - 8} Z`;

  el.sparklineSvg.innerHTML = `
    <defs>
      <linearGradient id="tempAreaGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#7c3aed" stop-opacity="0.32" />
        <stop offset="100%" stop-color="#7c3aed" stop-opacity="0.02" />
      </linearGradient>
    </defs>
    <path d="${areaPath}" fill="url(#tempAreaGrad)" />
    <path d="${linePath}" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    ${points
      .map(
        (p) => `
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="#7c3aed" stroke="#fff" stroke-width="2" />
        <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" text-anchor="middle" fill="currentColor" font-size="11" font-family="JetBrains Mono, monospace" font-weight="600">${p.v}°</text>
      `
      )
      .join("")}
  `;
}

function renderWeather(data) {
  currentData = data;
  el.apiSourceBadge.innerHTML = `<span class="live-dot"></span> ${escapeHtml(data.provider)}`;
  el.curCity.textContent = data.city;
  el.curRegion.textContent = data.region || "Global Location";
  el.curIcon.innerHTML = `<i class="fa-solid ${data.icon}"></i>`;
  el.curTemp.textContent = `${formatTemp(data.tempC)}${unit}`;
  el.curCondition.textContent = data.condition;
  el.curFeels.textContent = `Feels like ${formatTemp(data.feelsLikeC)}${unit}`;
  const today = data.daily[0];
  el.curMinmax.textContent = today
    ? `H: ${formatTemp(today.maxC)}${unit} • L: ${formatTemp(today.minC)}${unit}`
    : "";

  el.ciTime.textContent = data.localTime;
  el.ciTz.textContent = data.timezone;
  el.ciCoords.textContent =
    data.latitude !== undefined ? `${Number(data.latitude).toFixed(2)}, ${Number(data.longitude).toFixed(2)}` : "—";
  el.ciPop.textContent = formatPopulation(data.population);
  el.ciElev.textContent = data.elevationM !== null ? `${Math.round(data.elevationM)} m` : "—";
  el.ciUpdated.textContent = data.updatedAt;

  el.mHumidity.textContent = `${data.humidity ?? "--"}%`;
  el.mWind.textContent = formatWind(data.windKmh);
  el.mPressure.textContent = `${data.pressure ? Math.round(data.pressure) : "--"} hPa`;
  el.mClouds.textContent = `${data.clouds ?? "--"}%`;
  el.mExtraLabel.textContent = data.extraLabel;
  el.mExtra.textContent = data.extraValue;
  el.mSun.textContent = `${data.sunrise} / ${data.sunset}`;

  el.hourlySubtitle.textContent = `Next ${data.hourly.length} slots (°${unit})`;
  renderSparkline(data.hourly);
  el.hourlyStrip.innerHTML = data.hourly
    .map(
      (h) => `
        <div class="hour-tile">
          <span class="hour-time mono">${escapeHtml(h.time)}</span>
          <i class="fa-solid ${h.icon} hour-icon"></i>
          <strong class="hour-temp mono">${formatTemp(h.tempC)}</strong>
          <span class="hour-rain"><i class="fa-solid fa-droplet"></i> ${h.rainProb}%</span>
        </div>
      `
    )
    .join("");

  el.dailyDaysLabel.textContent = `${data.daily.length} Days`;
  if (data.daily.length) {
    const absMin = Math.min(...data.daily.map((d) => d.minC));
    const absMax = Math.max(...data.daily.map((d) => d.maxC));
    const span = Math.max(1, absMax - absMin);
    el.dailyList.innerHTML = data.daily
      .map((d, idx) => {
        const leftPct = ((d.minC - absMin) / span) * 100;
        const widthPct = Math.max(12, ((d.maxC - d.minC) / span) * 100);
        return `
          <div class="daily-row">
            <span class="daily-day">${weekdayLabel(d.date, idx)}</span>
            <i class="fa-solid ${d.icon} daily-icon" title="${escapeHtml(d.condition)}"></i>
            <span class="daily-rain"><i class="fa-solid fa-droplet"></i> ${d.rainProb}%</span>
            <div class="range-track">
              <div class="range-fill" style="left: ${leftPct.toFixed(1)}%; width: ${widthPct.toFixed(1)}%"></div>
            </div>
            <span class="daily-temps mono"><span class="low">${formatTemp(d.minC)}</span> / <strong>${formatTemp(d.maxC)}</strong></span>
          </div>
        `;
      })
      .join("");
  }

  syncPinButton();
  el.jsonViewer.textContent = JSON.stringify(data.rawJson, null, 2);
}

/* Loading Flows */
async function loadCity(cityName) {
  const clean = String(cityName || "").trim();
  if (!clean) return;
  el.suggestionsList.classList.add("hidden");
  setStatus(`Fetching live weather for ${clean}...`, false, false);
  try {
    const data = owmKey
      ? await fetchOpenWeatherMap(clean, owmKey)
      : await fetchOpenMeteoCity(clean);
    localStorage.setItem(LAST_CITY_KEY, data.city);
    renderWeather(data);
    setStatus("", false, true);
  } catch (err) {
    setStatus(err.message || "Could not load weather data.", true, false);
    showToast(err.message || "Failed to fetch weather.", "error");
  }
}

el.searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  loadCity(el.cityInput.value);
});

el.quickCities.addEventListener("click", (e) => {
  const chip = e.target.closest("[data-city]");
  if (!chip) return;
  el.cityInput.value = chip.dataset.city;
  loadCity(chip.dataset.city);
});

/* Autocomplete via Open-Meteo Geocoding */
el.cityInput.addEventListener("input", () => {
  const q = el.cityInput.value.trim();
  clearTimeout(suggestTimer);
  if (q.length < 2) {
    el.suggestionsList.classList.add("hidden");
    return;
  }
  suggestTimer = setTimeout(async () => {
    try {
      const resp = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          q
        )}&count=5&language=en&format=json`
      );
      if (!resp.ok) return;
      const data = await resp.json();
      const items = data.results || [];
      if (!items.length) {
        el.suggestionsList.classList.add("hidden");
        return;
      }
      el.suggestionsList.innerHTML = items
        .map(
          (loc) => `
            <button type="button" class="suggestion-item" data-pick-city="${escapeHtml(loc.name)}">
              <strong>${escapeHtml(loc.name)}</strong>
              <span>${escapeHtml([loc.admin1, loc.country].filter(Boolean).join(", "))}</span>
            </button>
          `
        )
        .join("");
      el.suggestionsList.classList.remove("hidden");
    } catch {
      el.suggestionsList.classList.add("hidden");
    }
  }, 260);
});

el.suggestionsList.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-pick-city]");
  if (!btn) return;
  el.cityInput.value = btn.dataset.pickCity;
  loadCity(btn.dataset.pickCity);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-input-wrap")) {
    el.suggestionsList.classList.add("hidden");
  }
});

/* Geolocation */
el.btnLocate.addEventListener("click", () => {
  if (!navigator.geolocation) {
    showToast("Geolocation is not supported in this browser.", "error");
    return;
  }
  setStatus("Detecting your location...", false, false);
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const data = await fetchOpenMeteoByCoords(pos.coords.latitude, pos.coords.longitude, {
          name: "My Location",
          admin1: "",
          country: "GPS",
        });
        renderWeather(data);
        setStatus("", false, true);
        showToast("Loaded weather for your current location!", "success");
      } catch (err) {
        setStatus(err.message, true, false);
      }
    },
    () => {
      setStatus("Location permission denied. Search for a city instead.", true, false);
    }
  );
});

/* Modals */
function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}
function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}
document.querySelectorAll("[data-close-modal]").forEach((node) => {
  node.addEventListener("click", () => closeModal(node.dataset.closeModal));
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeModal("json-modal");
    closeModal("api-modal");
  }
});

el.btnJsonInspector.addEventListener("click", () => openModal("json-modal"));
el.btnCopyJson.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(el.jsonViewer.textContent);
    showToast("Copied JSON to clipboard!", "success");
  } catch {
    showToast("Could not copy JSON.", "error");
  }
});

el.btnApiSettings.addEventListener("click", () => {
  el.owmKeyInput.value = owmKey;
  openModal("api-modal");
});
el.apiForm.addEventListener("submit", (e) => {
  e.preventDefault();
  owmKey = el.owmKeyInput.value.trim();
  if (owmKey) {
    localStorage.setItem(OWM_KEY, owmKey);
    showToast("Saved OpenWeatherMap API key.", "success");
  } else {
    localStorage.removeItem(OWM_KEY);
    showToast("Switched to Open-Meteo (free, no key).", "info");
  }
  closeModal("api-modal");
  loadCity(currentData ? currentData.city : "Coimbatore");
});
el.btnResetApi.addEventListener("click", () => {
  owmKey = "";
  el.owmKeyInput.value = "";
  localStorage.removeItem(OWM_KEY);
  closeModal("api-modal");
  showToast("Switched to Open-Meteo (free, no key).", "info");
  loadCity(currentData ? currentData.city : "Coimbatore");
});

/* Boot */
loadCity(localStorage.getItem(LAST_CITY_KEY) || "Coimbatore");
