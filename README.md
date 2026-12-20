# Project 4: Automated Live Weather & City Info App

An API-driven **Live Weather & City Info** application built in **two versions**:
1. **Interactive Web App (`index.html`)** — Ready to deploy directly on **Netlify** or **GitHub Pages** for your portfolio live link.
2. **Python CLI (`main.py`)** — REST API & JSON parsing command-line tool (uses `requests` if installed, else built-in `urllib`).

## Live API Support (Zero Setup Needed!)
- **Default — Open-Meteo REST API:** Free, live weather & geocoding with **no API key required**, so your portfolio link works immediately for every visitor.
- **Optional — OpenWeatherMap API:** Enter your own OpenWeatherMap API key in the web app's **API Settings** modal (stored only in your browser `localStorage`) or set `OPENWEATHER_API_KEY` for `main.py`.

## Features
- Global **city search with live autocomplete** + **Use My Location** (Geolocation API)
- Quick preset chips (`Coimbatore`, `Chennai`, `Pudukkottai`, `Bengaluru`, `London`, `Tokyo`) + **Pinned Favorite Cities**
- Instant **`°C` / `°F` toggle**
- Current weather card with **city metadata** (coordinates, timezone, local time, population, elevation)
- 6 atmospheric metric cards: **Humidity**, **Wind Speed**, **Pressure**, **Cloud Cover**, **UV Index / Visibility**, **Sunrise & Sunset**
- **24-Hour Forecast** with pure **SVG Temperature Curve** + **7-Day Forecast** range bars
- Built-in **JSON Inspector modal** showing the raw live REST API payload
- **Light / Dark theme** toggle matching the portfolio Purple & White theme

## Project Structure
```text
Project4/
├── index.html        # Web app UI (Netlify / GitHub Pages entry point)
├── style.css         # Responsive Purple & White / Dark theme styles
├── app.js            # REST API client (Open-Meteo + OpenWeatherMap), SVG charts
├── main.py           # Python 3 CLI weather tool
├── requirements.txt  # Optional requests dependency
└── README.md         # Documentation & deploy instructions
```

## Run Locally
### Web App
Open [index.html](index.html) directly in any browser (needs internet for live weather).

### Python CLI
```bash
pip install -r requirements.txt  # optional
python main.py
```

## Deploy (Netlify / GitHub Pages)
Push this folder to a new GitHub repo (e.g. `live-weather-app`), then:
- **Netlify:** Connect repo → Build command: *(empty)* → Publish directory: `.` → **Deploy**
- **GitHub Pages:** Settings → Pages → Branch: `main`, Folder: `/ (root)` → **Save**
