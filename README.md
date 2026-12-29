<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" width="112" alt="Stormline logo">
  </picture>
</p>

<h1 align="center">Stormline</h1>

Stormline shows live US radar, warnings and forecasts on one timeline, from NOAA data.

**[Open Stormline](https://austinz2428.github.io/Stormline/)**

![Nationwide view: radar over the United States, a count of every active alert by type, and the forecast for New York along the timeline](assets/nationwide.jpg)

<p align="center">
  <img src="assets/new-york.jpg" width="74%" alt="New York with rain on radar, warnings outlined on the map and the next 8 days">
  <img src="assets/phone.jpg" width="21.4%" alt="Stormline on a phone">
</p>

Open `index.html`, or serve the folder (`python -m http.server 8130`) if you want "Use my location", which some browsers only allow on http.

No build step, no API keys. Needs an internet connection.

Light and dark modes. It follows your device's setting until you use the sun/moon button beside the search box.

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
