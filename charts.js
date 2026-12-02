"use strict";

function makeTable(label, headings, rows) {
  const table = document.createElement("table");
  table.setAttribute("aria-label", label);
  const head = table.createTHead().insertRow();
  for (const title of headings) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = title;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    const title = document.createElement("th");
    title.scope = "row";
    title.textContent = row.label;
    tr.append(title);
    for (const value of row.values) {
      const cell = tr.insertCell();
      cell.textContent = Number.isFinite(value) ? value.toFixed(row.digits || 0) : "—";
      if (row.cloud && Number.isFinite(value)) {
        cell.style.backgroundColor = "rgba(133,149,224," + (0.06 + 0.65 * value / 100) + ")";
      }
    }
  }
  return table;
}

function renderHourly(instant, evening) {
  const root = $("hourly");
  root.replaceChildren();
  if (!data || !Number.isFinite(instant) || instant <= 0) {
    $("hourCaption").textContent = "等待当地日出或日落预报。";
    return;
  }
  const h = data.hourly;
  const indices = [];
  for (let i = 0; i < h.time.length; i++) {
    if (Math.abs(h.time[i] - instant) <= 4.5 * 3600) indices.push(i);
  }
  if (!indices.length) {
    $("hourCaption").textContent = "该时段暂无逐小时数据。";
    return;
  }
  const clock = {hour:"2-digit", minute:"2-digit", hourCycle:"h23"};
  const event = (evening ? "日落 " : "日出 ") + localTime(instant,clock);
  $("hourCaption").textContent = event + " · 当地时间 · 柱高表示该云层覆盖天空的比例。";
  const headings = indices.map(i => localTime(h.time[i], clock));
  const parameters = [
    ["高云（%）","cloud_cover_high"],["中云（%）","cloud_cover_mid"],["低云（%）","cloud_cover_low"],
    ["降水概率（%）","precipitation_probability"],["能见度（km）","visibility"],
    ["气温（°C）","temperature_2m"],["湿度（%）","relative_humidity_2m"],
    ["风速（km/h）","wind_speed_10m"],["阵风（km/h）","wind_gusts_10m"]
  ];
  const rows = parameters.map(([label,key],row) => ({
    label, cloud:row < 3, digits:key === "visibility" ? 1 : 0,
    values:indices.map(i => {
      const value = (h[key] || [])[i];
      return key === "visibility" && Number.isFinite(value) ? value / 1000 : value;
    })
  }));
  drawCloudChart(root, rows.slice(0,3), headings, indices.map(i=>h.time[i]), instant, event);
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "查看逐小时气象数据";
  details.append(summary,makeTable("当地逐小时观测预报",["气象要素",...headings],rows));
  root.append(details);
}

function renderDirection(event, values, evening) {
  const root = $("direction");
  root.replaceChildren();
  const phase = evening ? "日落" : "日出";
  $("rayTitle").textContent = phase + "方向的云层分布";
  updateRayMap(event, values);
  if (!event) {
    $("rayCaption").textContent = "等待太阳方位和方向云量预报。";
    return;
  }
  const compass = ["正北","东北","正东","东南","正南","西南","正西","西北"][Math.round(event.bearing / 45) % 8];
  const bearing = Math.round(event.bearing) % 360;
  $("rayCaption").textContent = "以「" + place.name.split(" · ")[0] + "」为起点，朝" + phase + "的" + compass + "方向（" + bearing + "°），沿地面量出 35 和 100 公里。下方可对照三个位置的云量。";
  const rows = ["高云覆盖（%）","中云覆盖（%）","低云覆盖（%）"].map((label,i)=>({
    label,cloud:true,values:[values[i],...event.points.map(p => p.clouds[i])]
  }));
  root.append(makeTable("朝太阳方向的云层覆盖率",["云层","观测点上空",compass+" 35 km",compass+" 100 km"],rows));
  const points = event.points.filter(p=>p.clouds.length);
  const note = document.createElement("p");
  if (points.length) {
    const low = Math.max(...points.map(p=>p.clouds[2]));
    const upper = Math.max(...points.map(p=>Math.max(p.clouds[0],p.clouds[1])));
    note.textContent = (points.length === 1 ? "仅一个方向点有预报。" : "") +
      (low < 20 ? "取样点低云较少，遮挡风险较低。" : low >= 60 ? "至少一处低云较多，可能遮挡近地平线霞光。" : "沿途有部分低云，地平线附近可能受遮挡。") +
      (upper < 15 ? "沿途中高云也很少，能被染亮的云层有限。" : "中高云有机会映出霞光，还需结合本地云量和能见度判断。");
  } else {
    note.textContent = data.loadingRays ? "正在加载沿途云量，暂按本地条件估算。" : "沿途云量缺测，当前评分仅使用本地预报。";
  }
  root.append(note);
}

function drawCloudChart(root, rows, headings, times, instant, eventLabel) {
  const colors = ["#f8ac83","#b89aee","#68c6d7"];
  const legend = document.createElement("div");
  legend.className = "cloudLegend";
  const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 800 228");
  svg.setAttribute("role","img");
  svg.setAttribute("aria-label","逐小时高、中、低云覆盖率，虚线标出太阳升落时刻");
  svg.classList.add("cloudPlot");
  function draw(tag, attrs, text) {
    const item = document.createElementNS(svg.namespaceURI,tag);
    for (const [key,value] of Object.entries(attrs)) item.setAttribute(key,value);
    if (text !== undefined) item.textContent = text;
    svg.append(item);
    return item;
  }
  const step = 730 / headings.length;
  const x = index => 48 + (index + 0.5) * step;
  const y = percent => 193 - 1.55 * percent;
  for (const tick of [0,25,50,75,100]) {
    draw("line",{x1:42,x2:788,y1:y(tick),y2:y(tick),stroke:"#434655"});
    draw("text",{x:36,y:y(tick)+4,"text-anchor":"end"},tick+"%");
  }
  const width = Math.min(13,step/4);
  rows.forEach((row,layer)=>{
    const label = document.createElement("span");
    label.style.setProperty("--series",colors[layer]);
    label.textContent = row.label.split("（")[0];
    legend.append(label);
    row.values.forEach((v,i)=>{
      if (!Number.isFinite(v)) return;
      const bar = draw("rect",{x:x(i)+(layer-1.5)*width,y:y(v)-1,width:width-2,height:1.55*v+1,fill:colors[layer],rx:2});
      const title = document.createElementNS(svg.namespaceURI,"title");
      title.textContent = headings[i]+" · "+label.textContent+" "+v+"%";
      bar.append(title);
    });
  });
  headings.forEach((h,i)=>draw("text",{x:x(i),y:216,"text-anchor":"middle"},h));
  const marker = x((instant-times[0])/3600);
  if (marker>=42 && marker<=788) {
    draw("line",{x1:marker,x2:marker,y1:26,y2:196,stroke:"#fff","stroke-dasharray":"4 4"});
    draw("text",{x:Math.min(739,Math.max(89,marker)),y:18,"text-anchor":"middle"},eventLabel);
  }
  root.append(legend,svg);
}

// Approximate WGS84 to GCJ-02 for the multi-marker URI, which takes AMap coordinates.
function amapCoords({latitude:lat, longitude:lon}) {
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

let rayLabels = [], mapMarkers = [], mapGeneration = 0;
function updateRayMap(event, values) {
  const container = $("rayMap"), link = $("amapLink");
  container.hidden = link.hidden = !event;
  if (!event) { link.removeAttribute("href"); mapGeneration++; return }
  const phase = mode === "sunset" ? "日落" : "日出";
  const markers = [place,...event.points].map((point,i)=>{
    const name = i ? phase+"方向 "+point.km+" 公里" : "观测点 "+place.name.split(" · ")[0].replace(/[,|]/g," ");
    return [...amapCoords(point).map(n=>n.toFixed(6)), name].join(",");
  });
  const url = new URL("https://uri.amap.com/marker");
  url.search = new URLSearchParams({markers:markers.join("|"),src:"skyglow",callnative:"0"});
  const names = ["观测点","35 公里","100 公里"];
  rayLabels = [values,...event.points.map(p=>p.clouds)].map((clouds,i)=>{
    const levels = ["高云","中云","低云"].map((name,j)=>{
      const v = clouds[j];
      return "<span>"+name+" <b>"+(Number.isFinite(v) ? Math.round(v)+"%" : "—")+"</b></span>";
    });
    const info = i && !clouds.length ? (data.loadingRays ? "云量加载中…" : "云量缺测") : levels.join("");
    const northward = event.points[1].latitude > place.latitude;
    const direction = i === 1 ? "top" : (i === 0 ? !northward : northward) ? "bottom" : "top";
    return {direction,content:'<div class="mapCloud"><strong>'+names[i]+'</strong>'+info+'</div>'};
  });
  if (link.href === url.href) {
    mapMarkers.forEach((marker,i)=>marker.setLabel(rayLabels[i]));
    return;
  }
  link.href = url.href;
  drawSamplingDiagram(container, event);
  mapMarkers = [];
  mountAmap(container, [place,...event.points].map(amapCoords), ++mapGeneration);
}

function drawSamplingDiagram(container, event) {
  const chart = document.createElementNS("http://www.w3.org/2000/svg","svg");
  chart.setAttribute("viewBox","0 0 440 240");
  chart.setAttribute("role","img");
  chart.setAttribute("aria-label","取样方位示意图，正北朝上");
  function add(tag, attributes, text) {
    const el = document.createElementNS(chart.namespaceURI,tag);
    for (const [key,value] of Object.entries(attributes)) el.setAttribute(key,value);
    if (text !== undefined) el.textContent = text;
    chart.append(el);
  }
  const angle = event.bearing * Math.PI / 180;
  const dx = 155*Math.sin(angle), dy = -155*Math.cos(angle);
  const point = km => [220 + dx*(km/100-.5), 125 + dy*(km/100-.5)];
  const [x1,y1] = point(0), [x2,y2] = point(100);
  add("text",{x:14,y:23},"取样方位示意图");
  add("text",{x:377,y:23},"↑ 北");
  add("line",{x1,y1,x2,y2,stroke:"#ffba90","stroke-width":3,"stroke-dasharray":"5 4"});
  for (const km of [0,35,100]) {
    const [cx,cy] = point(km);
    add("circle",{cx,cy,r:6,fill:km ? "#ffba90" : "#8adad8",stroke:"#141924","stroke-width":2});
    add("text",{x:cx,y:cy+(km===35 ? 23 : -13),"text-anchor":"middle"},km ? km+" 公里" : "观测点");
  }
  container.replaceChildren(chart);
}

let sdkPromise, nativeMap;
function loadAmap(config) {
  if (sdkPromise) return sdkPromise;
  window._AMapSecurityConfig = config.serviceHost ? {serviceHost:config.serviceHost} : {securityJsCode:config.securityJsCode};
  sdkPromise = new Promise((resolve,reject)=>{
    const script = document.createElement("script");
    window.skyglowMapReady = () => resolve(window.AMap);
    script.onerror = () => { sdkPromise = null; script.remove(); reject(new Error("地图加载失败")) };
    script.src = "https://webapi.amap.com/maps?v=2.0&key="+encodeURIComponent(config.key)+"&callback=skyglowMapReady";
    document.head.append(script);
  });
  return sdkPromise;
}

async function mountAmap(container, coords, generation) {
  if (nativeMap) { nativeMap.destroy(); nativeMap = null }
  const config = window.skyglowAmap;
  if (!config || !config.key) return;
  let host;
  try {
    const api = await loadAmap(config);
    if (container.hidden || generation !== mapGeneration) return;
    host = document.createElement("div");
    host.className = "nativeMap";
    container.append(host);
    nativeMap = new api.Map(host,{viewMode:"2D",center:coords[0],zoom:8,scrollWheel:false});
    const markers = coords.map((position,i)=>new api.Marker({position,label:rayLabels[i]}));
    mapMarkers = markers;
    nativeMap.add([new api.Polyline({path:coords,strokeColor:"#a64432",strokeWeight:3}),...markers]);
    nativeMap.setFitView(markers,true,[108,66,88,66]);
  } catch {
    if (host) host.remove();
  }
}
