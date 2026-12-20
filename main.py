"""Automated Live Weather & City Info App (Mini Project).

A REST API & JSON parsing Python CLI tool that retrieves live weather conditions,
city metadata, humidity, wind, and multi-day forecasts for any city worldwide.

Providers:
- Default (no key needed): Open-Meteo Geocoding + Forecast REST APIs
- Optional: OpenWeatherMap API when OPENWEATHER_API_KEY env var is set
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from typing import Any, Dict, List, Optional

try:
    import requests  # type: ignore
except ImportError:
    requests = None


WMO_DESCRIPTIONS: Dict[int, str] = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Foggy",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    80: "Slight rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
}


def http_get_json(url: str, params: Optional[Dict[str, Any]] = None, timeout: int = 12) -> dict:
    """Fetch JSON via requests if available, else standard-library urllib."""
    if requests is not None:
        resp = requests.get(url, params=params, timeout=timeout)
        resp.raise_for_status()
        return resp.json()

    full_url = url
    if params:
        full_url = f"{url}?{urllib.parse.urlencode(params)}"
    req = urllib.request.Request(full_url, headers={"User-Agent": "PythonWeatherMiniApp/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_open_meteo(city: str) -> dict:
    """Resolve city coordinates and fetch live weather + 5-day forecast (no API key)."""
    geo_data = http_get_json(
        "https://geocoding-api.open-meteo.com/v1/search",
        params={"name": city, "count": 1, "language": "en", "format": "json"},
    )
    results = geo_data.get("results") or []
    if not results:
        raise LookupError(f"City '{city}' not found.")

    loc = results[0]
    lat, lon = loc["latitude"], loc["longitude"]
    weather_data = http_get_json(
        "https://api.open-meteo.com/v1/forecast",
        params={
            "latitude": lat,
            "longitude": lon,
            "current": (
                "temperature_2m,relative_humidity_2m,apparent_temperature,"
                "weather_code,wind_speed_10m,pressure_msl,cloud_cover"
            ),
            "daily": (
                "weather_code,temperature_2m_max,temperature_2m_min,"
                "precipitation_probability_max,sunrise,sunset"
            ),
            "timezone": "auto",
            "forecast_days": 5,
        },
    )

    cur = weather_data["current"]
    daily = weather_data["daily"]
    code = int(cur.get("weather_code", 0))
    forecast: List[dict] = []
    for idx, day_str in enumerate(daily.get("time", [])):
        d_code = int(daily["weather_code"][idx])
        forecast.append(
            {
                "date": day_str,
                "condition": WMO_DESCRIPTIONS.get(d_code, f"Code {d_code}"),
                "temp_min": daily["temperature_2m_min"][idx],
                "temp_max": daily["temperature_2m_max"][idx],
                "rain_prob": daily["precipitation_probability_max"][idx],
            }
        )

    return {
        "provider": "Open-Meteo",
        "city": loc.get("name", city),
        "region": loc.get("admin1", ""),
        "country": loc.get("country", ""),
        "latitude": lat,
        "longitude": lon,
        "timezone": weather_data.get("timezone", "UTC"),
        "population": loc.get("population"),
        "elevation_m": weather_data.get("elevation"),
        "temperature_c": cur.get("temperature_2m"),
        "feels_like_c": cur.get("apparent_temperature"),
        "humidity": cur.get("relative_humidity_2m"),
        "wind_kmh": cur.get("wind_speed_10m"),
        "pressure_hpa": cur.get("pressure_msl"),
        "cloud_cover": cur.get("cloud_cover"),
        "condition": WMO_DESCRIPTIONS.get(code, f"Code {code}"),
        "sunrise": daily["sunrise"][0][-5:] if daily.get("sunrise") else "—",
        "sunset": daily["sunset"][0][-5:] if daily.get("sunset") else "—",
        "observed_at": cur.get("time", datetime.now().isoformat(timespec="minutes")),
        "forecast": forecast,
    }


def fetch_openweathermap(city: str, api_key: str) -> dict:
    """Fetch live weather + 5-day forecast from OpenWeatherMap REST API."""
    cur_data = http_get_json(
        "https://api.openweathermap.org/data/2.5/weather",
        params={"q": city, "appid": api_key, "units": "metric"},
    )
    fc_data = http_get_json(
        "https://api.openweathermap.org/data/2.5/forecast",
        params={"q": city, "appid": api_key, "units": "metric"},
    )

    by_day: Dict[str, List[dict]] = {}
    for entry in fc_data.get("list", []):
        day_str = entry["dt_txt"][:10]
        by_day.setdefault(day_str, []).append(entry)

    forecast: List[dict] = []
    for day_str in sorted(by_day)[:5]:
        items = by_day[day_str]
        temps = [item["main"]["temp"] for item in items]
        mid = items[len(items) // 2]
        forecast.append(
            {
                "date": day_str,
                "condition": mid["weather"][0]["description"].title(),
                "temp_min": round(min(temps), 1),
                "temp_max": round(max(temps), 1),
                "rain_prob": round(max(i.get("pop", 0) for i in items) * 100),
            }
        )

    sys_info = cur_data.get("sys", {})
    coord = cur_data.get("coord", {})
    main_info = cur_data.get("main", {})
    wind = cur_data.get("wind", {})
    tz_offset = cur_data.get("timezone", 0)
    sunrise_ts = sys_info.get("sunrise")
    sunset_ts = sys_info.get("sunset")

    return {
        "provider": "OpenWeatherMap",
        "city": cur_data.get("name", city),
        "region": "",
        "country": sys_info.get("country", ""),
        "latitude": coord.get("lat"),
        "longitude": coord.get("lon"),
        "timezone": f"UTC{tz_offset / 3600:+.1f}".replace(".0", ""),
        "population": fc_data.get("city", {}).get("population"),
        "elevation_m": None,
        "temperature_c": main_info.get("temp"),
        "feels_like_c": main_info.get("feels_like"),
        "humidity": main_info.get("humidity"),
        "wind_kmh": round(float(wind.get("speed", 0)) * 3.6, 1),
        "pressure_hpa": main_info.get("pressure"),
        "cloud_cover": cur_data.get("clouds", {}).get("all"),
        "condition": cur_data["weather"][0]["description"].title(),
        "sunrise": datetime.utcfromtimestamp(sunrise_ts + tz_offset).strftime("%H:%M") if sunrise_ts else "—",
        "sunset": datetime.utcfromtimestamp(sunset_ts + tz_offset).strftime("%H:%M") if sunset_ts else "—",
        "observed_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "forecast": forecast,
    }


def fetch_weather(city: str) -> dict:
    """Use OpenWeatherMap when OPENWEATHER_API_KEY is set, otherwise Open-Meteo."""
    api_key = os.getenv("OPENWEATHER_API_KEY", "").strip()
    if api_key:
        return fetch_openweathermap(city, api_key)
    return fetch_open_meteo(city)


def print_weather_report(data: dict) -> None:
    location = ", ".join(p for p in [data["city"], data["region"], data["country"]] if p)
    print("\n" + "=" * 62)
    print(f"  {location}  [{data['provider']} Live]")
    print("=" * 62)
    print(f"  Condition   : {data['condition']}")
    print(f"  Temperature : {data['temperature_c']}°C  (Feels like: {data['feels_like_c']}°C)")
    print(f"  Humidity    : {data['humidity']}%   | Wind: {data['wind_kmh']} km/h")
    print(f"  Pressure    : {data['pressure_hpa']} hPa | Clouds: {data['cloud_cover']}%")
    print(f"  Sunrise     : {data['sunrise']} | Sunset: {data['sunset']}")
    print(f"  Coordinates : {data['latitude']}, {data['longitude']} ({data['timezone']})")
    if data.get("population"):
        print(f"  Population  : {data['population']:,}")
    if data.get("elevation_m") is not None:
        print(f"  Elevation   : {data['elevation_m']} m")
    print("-" * 62)
    print("  5-Day Forecast:")
    for day in data["forecast"]:
        print(
            f"    {day['date']}  {day['condition']:<26} "
            f"{day['temp_min']:>4}° / {day['temp_max']:>4}°C  Rain: {day['rain_prob']}%"
        )
    print("=" * 62)


def main() -> None:
    provider = "OpenWeatherMap" if os.getenv("OPENWEATHER_API_KEY") else "Open-Meteo (no key needed)"
    print("==============================================")
    print("  Automated Live Weather & City Info App")
    print(f"  Provider: {provider}")
    print("==============================================")

    while True:
        try:
            city = input("\nEnter city name (or 'q' to quit) [Coimbatore]: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nGoodbye!")
            break
        if city.lower() in {"q", "quit", "exit"}:
            print("Goodbye!")
            break
        city = city or "Coimbatore"
        try:
            report = fetch_weather(city)
            print_weather_report(report)
        except LookupError as exc:
            print(f"  Not found: {exc}")
        except Exception as exc:
            print(f"  Error fetching weather: {exc}")


if __name__ == "__main__":
    main()
