// Approximate WGS84 to GCJ-02 for the embedded AMap.
export function amapCoords({latitude:lat, longitude:lon}) {
  if (lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271) return [lon,lat];
  const x = lon - 105, y = lat - 35, pi = Math.PI;
  const waves = (z, a, b) => 2/3 * (a*Math.sin(z*pi) + b*Math.sin(z*pi/3));
  const common = 40/3 * (Math.sin(6*x*pi) + Math.sin(2*x*pi));
  const dy = -100 + 2*x + 3*y + 0.2*y*y + 0.1*x*y + 0.2*Math.sqrt(Math.abs(x))
    + common + waves(y,20,40) + waves(y/12,160,0) + 640/3*Math.sin(y*pi/30);
  const dx = 300 + x + 2*y + 0.1*x*x + 0.1*x*y + 0.1*Math.sqrt(Math.abs(x))
    + common + waves(x,20,40) + waves(x/12,150,0) + 200*Math.sin(x*pi/30);
  const rad = lat*pi/180, eccentricity = 0.006693421622965943;
  const v = 1 - eccentricity*Math.sin(rad)**2, a = 6378245;
  return [lon + dx*Math.sqrt(v)*180/(a*Math.cos(rad)*pi),
    lat + dy*v**1.5*180/(a*(1-eccentricity)*pi)];
}

let sdkPromise
export function loadAmap() {
  if (window.AMap?.Map) return Promise.resolve(window.AMap)
  if (sdkPromise) return sdkPromise
  const serviceHost = import.meta.env.VITE_AMAP_SERVICE_HOST
  window._AMapSecurityConfig = serviceHost ? { serviceHost } : { securityJsCode: import.meta.env.VITE_AMAP_SECURITY_JS_CODE }
  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    window.skyglowMapReady = () => resolve(window.AMap)
    script.onerror = () => { sdkPromise = null; script.remove(); reject(new Error('地图加载失败')) }
    script.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(import.meta.env.VITE_AMAP_WEB_KEY) + '&callback=skyglowMapReady'
    document.head.append(script)
  })
  return sdkPromise
}
