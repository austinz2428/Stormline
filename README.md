# Stormline

Live US radar, warnings and forecasts. Open `index.html`, or serve the folder (`python -m http.server 8130`) if you want "Use my location", which some browsers only allow on http.

No build step, no API keys. Needs an internet connection.

| Data | Source | Refresh |
|---|---|---|
| Alerts | api.weather.gov, boundaries from NOAA's watch/warning map service | 1 min, 5 min |
| Current conditions | Nearest NWS station that has reported within 2 hours | 10 min |
| Forecast | NWS hourly, grid and 7-day; Open-Meteo if NWS is down (labelled in the header) | 10 min |
| Observed radar | NEXRAD composite via Iowa State | 90 s |
| Forecast radar | HRRR simulated reflectivity via Iowa State | 15 min |
| Severe storm risk | Storm Prediction Center | 20 min |
| Storm reports | NWS local storm reports via Iowa State | 5 min |
| Tropical cyclones | National Hurricane Center | 30 min |
| Storm energy (CAPE) | Open-Meteo | 10 min |

Not a replacement for official warnings: feeds can lag or fail. Keep Wireless Emergency Alerts or a NOAA Weather Radio on.
