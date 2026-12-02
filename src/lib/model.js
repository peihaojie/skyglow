"use strict";
export const fields = ["cloud_cover_high", "cloud_cover_mid", "cloud_cover_low", "precipitation_probability", "visibility", "temperature_2m", "relative_humidity_2m", "dew_point_2m", "wind_speed_10m", "wind_gusts_10m", "cloud_cover", "pressure_msl"];
function cloudFit(percent) {
  if (percent < 55) return percent / 55;
  return percent <= 75 ? 1 : 1 - (percent - 75) * 0.016;
}
export function glowScore([high, mid, low, rain, visibility], sightline = []) {
  if (![high, mid, low, rain].every(n => Number.isFinite(n) && n >= 0 && n <= 100)
      || !Number.isFinite(visibility) || visibility < 0) return null;
  const cloudCanvas = (h, m) => Math.max(cloudFit(h), 0.85 * cloudFit(m));
  const usable = sightline.filter(point => point.clouds.length === 3 &&
    point.clouds.every(value => Number.isFinite(value) && value >= 0 && value <= 100));
  let canvas = cloudCanvas(high, mid);
  let transmission = 1;
  if (usable.length) {
    let canvasSum = 0, blockageSum = 0;
    for (const {clouds: [h, m, l]} of usable) {
      canvasSum += cloudCanvas(h, m);
      blockageSum += Math.max(l / 100, 0.45 * Math.max(0, (m - 60) / 40));
    }
    canvas = 0.7 * canvas + 0.3 * canvasSum / usable.length;
    transmission -= 0.7 * blockageSum / usable.length;
  }
  return Math.round(100 * canvas * transmission * (1 - 0.008 * low) * (1 - 0.0065 * rain)
    * (0.4 + 0.6 * Math.min(1, visibility / 20000)));
}
export function sampleEvent(hourly, instant) {
  if (!Number.isFinite(instant) || instant <= 0) return [];
  const end = hourly.time.findIndex(t => t >= instant);
  if (end < 0) return [];
  const start = hourly.time[end] === instant ? end : end - 1;
  if (start < 0 || hourly.time[end] - hourly.time[start] > 3600) return [];
  const fraction = start === end ? 0 : (instant - hourly.time[start]) / (hourly.time[end] - hourly.time[start]);
  return fields.map(key => {
    const series = hourly[key] || [];
    // These values describe the hour ending at this timestamp.
    if (key === "precipitation_probability" || key === "wind_gusts_10m") {
      return Number.isFinite(series[end]) ? series[end] : null;
    }
    const a = series[start], b = series[end];
    return Number.isFinite(a) && Number.isFinite(b) ? a + fraction * (b - a) : null;
  });
}

// Approximate solar coordinates at the API event instant, measured clockwise from true north.
export function solarBearing(instant, latitude, longitude) {
  const rad = Math.PI / 180;
  const days = instant / 86400 - 10957.5; // Days since J2000.0
  const anomaly = (357.529 + 0.98560028 * days) * rad;
  const ecliptic = (280.459 + 0.98564736 * days + 1.915 * Math.sin(anomaly)
    + 0.020 * Math.sin(2 * anomaly)) * rad;
  const tilt = (23.439 - 0.00000036 * days) * rad;
  const declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic));
  const ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic));
  const hour = (280.46061837 + 360.98564736629 * days + longitude) * rad - ascension;
  const lat = latitude * rad;
  return (180 + Math.atan2(Math.sin(hour), Math.cos(hour) * Math.sin(lat)
    - Math.tan(declination) * Math.cos(lat)) / rad) % 360;
}
export function rayPoint(place, bearing, km) {
  const rad = Math.PI / 180, lat = place.latitude * rad;
  const arc = km / 6371, angle = bearing * rad;
  const target = Math.asin(Math.sin(lat) * Math.cos(arc) + Math.cos(lat) * Math.sin(arc) * Math.cos(angle));
  const delta = Math.atan2(Math.sin(angle) * Math.sin(arc) * Math.cos(lat), Math.cos(arc) - Math.sin(lat) * Math.sin(target));
  return {latitude: +(target / rad).toFixed(4), longitude: +(((place.longitude + delta / rad + 540) % 360) - 180).toFixed(4)};
}
