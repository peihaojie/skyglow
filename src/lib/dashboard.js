import { fields, glowScore, sampleEvent, solarBearing, rayPoint } from "./model"
import { cityDirectory } from "./cities"

export function startForecast() {
  const $ = id => document.getElementById(id);
  const defaultPlace = {name:"深圳 · 默认地点", latitude:22.5431, longitude:114.0579};
  let place = defaultPlace, data = null, mode = "sunset", day = 0, request = 0, searchId = 0;
  try {
    const saved = JSON.parse(localStorage.getItem("skyglow-place"));
    if (saved && saved.name !== "杭州 · 默认地点" && typeof saved.name === "string" && !saved.name.startsWith("我的位置 · ") && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude)) place = saved;
  } catch {}
  const labels = ["高云量","中云量","低云量","小时降水概率","能见度","气温","相对湿度","露点","10 米风速","小时最大阵风","总云量","海平面气压"];
  function localTime(seconds, options) {
    return new Intl.DateTimeFormat("zh-CN",{timeZone:data.timezone,...options}).format(seconds*1000);
  }
  const clock = {hour:"2-digit",minute:"2-digit",hourCycle:"h23"};
  function render() {
    const evening = mode === "sunset", name = evening ? "晚霞" : "朝霞";
    const times = data ? data.daily[mode] : [];
    const values = data ? sampleEvent(data.hourly,times[day]) : [];
    const event = data && data.rays.get(times[day]);
    const score = glowScore(values, event && event.points || []);
    renderDirection(event, values, evening);
    renderHourly(times[day], evening);
    $("heroLabel").textContent = name+"指数";
    $("score").textContent = score === null ? "—" : score;
    $("verdict").textContent = score === null ? "暂无评分" : score >= 75 ? "观赏条件佳" : score >= 50 ? "值得留意" : score >= 25 ? "观赏条件一般" : "观赏条件较弱";
    $("heroDate").textContent = data ? localTime(data.daily.time[day],{month:"long",day:"numeric",weekday:"long"}) : "当地预报";
    $("place").textContent = place.name;
    $("heroTime").textContent = times[day] > 0 ? (evening ? "日落 " : "日出 ") + localTime(times[day],clock) : "";
    $("heroTime").hidden = !times[day];
    $("event").textContent = Number.isFinite(times[day]) && times[day]>0 ? (evening?"日落 ":"日出 ")+localTime(times[day],{hour:"2-digit",minute:"2-digit",hourCycle:"h23"})+" · "+data.timezone : "暂无当地日出或日落时刻";
    $("days").replaceChildren();
    for(let i=0;i<3;i++){
      const btn=document.createElement("button"), value=document.createElement("b");
      btn.className="ui-control row";btn.disabled=!data;btn.setAttribute("aria-pressed",String(i===day));
      const dateLabel = document.createElement("span");
      dateLabel.className = "day-label";
      const title = document.createElement("strong"), date = document.createElement("small");
      title.textContent = ["今天","明天","后天"][i];
      date.textContent = data ? localTime(data.daily.time[i], {month:"numeric",day:"numeric"}) : "—";
      dateLabel.append(title,date);
      if (times[i] > 0) {
        const time = document.createElement("small");
        time.className = "day-time";
        time.textContent = localTime(times[i],clock);
        dateLabel.append(time);
      }
      btn.append(dateLabel);
      const dailyScore=data?glowScore(sampleEvent(data.hourly,times[i]), (data.rays.get(times[i]) || {}).points):null;
      if (dailyScore !== null) btn.style.setProperty("--level", dailyScore + "%");
      value.textContent=dailyScore===null?"—":dailyScore+" 分";btn.append(value);
      btn.onclick=()=>{day=i;render();$("days").children[i].focus({preventScroll:true})};$("days").append(btn);
    }
    $("metrics").replaceChildren();
    labels.forEach((label,i)=>{
      const box=document.createElement("div"), key=document.createElement("small"), val=document.createElement("strong");
      box.className="metric";key.textContent=label;
      val.textContent=Number.isFinite(values[i]) ? (i===4?(values[i]/1000).toFixed(1):Math.round(values[i]))+["%","%","%","%"," km"," °C","%"," °C"," km/h"," km/h","%"," hPa"][i] : "—";
      box.append(key,val);$("metrics").append(box);
    });
  }
  async function json(url,params){
    const ctrl=new AbortController(), timer=setTimeout(()=>ctrl.abort(),12000);
    try{
      const response=await fetch(url+"?"+new URLSearchParams(params),{signal:ctrl.signal});
      if(!response.ok) throw Error(String(response.status));
      return await response.json();
    } finally {clearTimeout(timer)}
  }
  function planRays(result, site) {
    const rays = new Map();
    for (const mode of ["sunrise","sunset"]) {
      for (const instant of result.daily[mode].slice(0,3)) {
        if (!Number.isFinite(instant) || instant <= 0) continue;
        const bearing = solarBearing(instant, site.latitude, site.longitude);
        const points = [35,100].map(km => ({...rayPoint(site, bearing, km), km, instant, clouds: []}));
        rays.set(instant, {bearing, points});
      }
    }
    return rays;
  }
  async function loadRayClouds(result) {
    const points = [];
    for (const ray of result.rays.values()) points.push(...ray.points);
    if (!points.length) return;
    const response = await json("https://api.open-meteo.com/v1/forecast", {
      latitude: points.map(p => p.latitude).join(","),
      longitude: points.map(p => p.longitude).join(","),
      hourly: fields.slice(0,3).join(","), cell_selection:"nearest",
      timezone:result.timezone, timeformat:"unixtime", forecast_days:4
    });
    if (!Array.isArray(response)) return;
    response.forEach((site,index) => {
      const point = points[Number.isInteger(site.location_id) ? site.location_id : index];
      if (!point || !site.hourly || !Array.isArray(site.hourly.time)) return;
      const clouds = sampleEvent(site.hourly, point.instant).slice(0,3);
      if (clouds.length === 3 && clouds.every(n => Number.isFinite(n) && n >= 0 && n <= 100)) point.clouds = clouds;
    });
  }
  async function forecast(next=place){
    const version=++request;
    const keepForecast = next.latitude === place.latitude && next.longitude === place.longitude && data;
    const selectedDate = keepForecast ? data.daily.time[day] : undefined;
    place = next;
    if (!keepForecast) { data=null; day=0; render(); }
    $("retry").disabled = true;
    $("status").textContent="正在获取当地预报…";
    try{
      const result=await json("https://api.open-meteo.com/v1/forecast",{latitude:place.latitude,longitude:place.longitude,hourly:fields.join(","),daily:"sunrise,sunset",timezone:"auto",timeformat:"unixtime",forecast_days:4});
      if(version!==request)return;
      if(!result.hourly || !result.hourly.time.length || !result.daily || result.daily.time.length<3 || !result.daily.sunset || !result.daily.sunrise)throw Error();
      result.rays = planRays(result, next);
      result.loadingRays = true;
      day = Math.max(0,result.daily.time.slice(0,3).indexOf(selectedDate));
      data=result;render();
      try{localStorage.setItem("skyglow-place",JSON.stringify(place))}catch{}
      $("status").textContent="预报获取于当地 "+localTime(Date.now()/1000,{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
      try { await loadRayClouds(result) } catch { /* Keep the usable local forecast. */ }
      if (version !== request) return;
      result.loadingRays = false;
      render();
    }catch(error){
      if(version!==request)return;
      const message = error.message==="429" ? "请求过于频繁，请稍后刷新。" : "天气数据暂时无法获取，请检查网络后刷新。";
      $("status").textContent = data ? message + " 当前为上次获取的预报。" : message;
    } finally {
      if (version === request) $("retry").disabled = false;
    }
  }
  function openCities() {
    $("query").value="";
    $("cities").showModal();
    suggestCities();
    $("query").focus();
  }
  document.querySelectorAll(".close").forEach(btn=>btn.onclick=()=>btn.closest("dialog").close());
  let searchTimer;
  function suggestCities(composing = false) {
    const version = ++searchId;
    clearTimeout(searchTimer);
    const term = $("query").value.trim();
    $("results").replaceChildren();
    const normalize = text => text.toLowerCase().replace(/[’'\s-]/g,"");
    const query = normalize(term);
    function addCity(name, latitude, longitude) {
      const btn = document.createElement("button");
      btn.className = "ui-control";
      const [label,...region] = name.split(" · ");
      const title = document.createElement("strong");
      title.textContent = label;
      btn.append(title);
      if (region.length) {
        const detail = document.createElement("small");
        detail.textContent = region.join(" · ");
        btn.append(detail);
      }
      btn.onclick = () => {
        $("cities").close();
        forecast({name,latitude,longitude});
      };
      $("results").append(btn);
    }
    if (!query) {
      $("searchStatus").textContent = "输入城市、区县或拼音即可查找。";
      return;
    }
    const matches = [];
    for (const [name,en,city,province,latitude,longitude] of cityDirectory) {
      const aliases = [name, normalize(en),city === name+"市" ? city : "",province+city+name,city+name];
      const exact = aliases.includes(query);
      if (exact || aliases.some(key => key.startsWith(query))) {
        matches.push({name,city,province,latitude,longitude,rank:exact ? 0 : name.startsWith(query) || normalize(en).startsWith(query) ? 1 : 2});
      }
    }
    const isCity = p => p.city === p.name || p.city === p.name+"市";
    matches.sort((a,b)=>a.rank-b.rank || Number(isCity(b))-Number(isCity(a)) || a.name.length-b.name.length);
    const local = matches.slice(0,8);
    for (const p of local) addCity([...new Set([p.name,p.city,p.province])].join(" · "),p.latitude,p.longitude);
    $("searchStatus").textContent = local.length ? "点击地点查看预报" : query.length < 2 ? "请继续输入城市名或拼音。" : "正在查找其他地点…";
    if (composing || query.length < 2) return;
    searchTimer = setTimeout(async () => {
      try {
        const response = await json("https://geocoding-api.open-meteo.com/v1/search",{name:term, language:"zh", count:7});
        if (version !== searchId) return;
        for (const city of response.results || []) {
          if (local.some(p => city.name === p.name && Math.abs(p.latitude-city.latitude)<0.2 && Math.abs(p.longitude-city.longitude)<0.2)) continue;
          addCity([...new Set([city.name,city.admin1,city.country].filter(Boolean))].join(" · "),city.latitude,city.longitude);
        }
        $("searchStatus").textContent = $("results").childElementCount ? "点击地点查看预报" : "没有匹配地点，请试试拼音或附近城市。";
      } catch {
        if (version === searchId && !local.length) $("searchStatus").textContent = "本地目录未匹配，在线搜索连接失败。可更换关键词重试。";
      }
    }, 250);
  }
  $("query").oninput = e => suggestCities(e.isComposing);
  $("query").oncompositionend = () => suggestCities();
  $("cities").onclose = () => { clearTimeout(searchTimer); searchId++ };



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
    const wasOpen = root.querySelector("details")?.open;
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
      ["小时降水概率（%）","precipitation_probability"],["能见度（km）","visibility"],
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
    details.open = Boolean(wasOpen);
    const summary = document.createElement("summary");
    summary.textContent = "查看逐小时气象数据";
    const scroll = document.createElement("div");
    scroll.className = "scrollTable";
    scroll.tabIndex = 0;
    scroll.setAttribute("aria-label","逐小时气象表，可横向滚动");
    scroll.append(makeTable("当地逐小时观测预报",["气象要素",...headings],rows));
    details.append(summary,scroll);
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

  let cloudResize;
  function drawCloudChart(root, rows, headings, times, instant, eventLabel) {
    const colors = ["#f8ac83","#b89aee","#68c6d7"];
    const legend = document.createElement("div");
    legend.className = "cloudLegend";
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    const viewWidth = Math.max(265, Math.min(800, root.clientWidth || 800));
    svg.setAttribute("viewBox","0 0 "+viewWidth+" 228");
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
    const step = (viewWidth - 65) / headings.length;
    const x = index => 54 + (index + 0.5) * step;
    const y = percent => 193 - 1.55 * percent;
    for (const tick of [0,25,50,75,100]) {
      draw("line",{x1:47,x2:viewWidth-8,y1:y(tick),y2:y(tick),stroke:"var(--chart-grid)"});
      draw("text",{x:42,y:y(tick)+4,fill:"var(--chart-ink)","text-anchor":"end"},tick+"%");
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
    const tickInterval = Math.max(1, Math.ceil(52 / step));
    headings.forEach((time, i) => {
      const last = headings.length - 1;
      if (i !== last && (i % tickInterval !== 0 || (i > 0 && last - i < tickInterval))) return;
      draw("text",{x:x(i),y:216,fill:"var(--chart-ink)","text-anchor":"middle"},time);
    });
    const marker = x((instant-times[0])/3600);
    if (marker>=42 && marker<=viewWidth-8) {
      draw("line",{x1:marker,x2:marker,y1:26,y2:196,stroke:"var(--chart-ink)","stroke-dasharray":"4 4"});
      draw("text",{x:Math.min(viewWidth-48,Math.max(54,marker)),y:18,fill:"var(--chart-ink)","text-anchor":"middle"},eventLabel);
    }
    root.append(legend,svg);
    if (cloudResize) cloudResize.disconnect();
    cloudResize = new ResizeObserver(()=>{
      if (Math.abs(Math.max(265,Math.min(800,root.clientWidth)) - viewWidth) < 2 || !svg.isConnected || root.clientWidth > 800 && viewWidth === 800) return;
      legend.remove();
      svg.remove();
      drawCloudChart(root, rows, headings, times, instant, eventLabel);
      const details = root.querySelector("details");
      if (details) root.append(details);
    });
    cloudResize.observe(root);
  }

  // Approximate WGS84 to GCJ-02 for the embedded AMap.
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

  let rayLabels = [], mapMarkers = [], mapGeneration = 0, lastMapKey = "";
  function updateRayMap(event, values) {
    const container = $("rayMap");
    container.hidden = !event;
    if (!event) { lastMapKey = ""; mapGeneration++; return }
    const coordinates = [place,...event.points].map(amapCoords);
    const mapKey = JSON.stringify([mode,coordinates]);
    const names = ["观测点","35 公里","100 公里"];
    rayLabels = [values,...event.points.map(p=>p.clouds)].map((clouds,i)=>{
      const levels = ["高云","中云","低云"].map((name,j)=>{
        const v = clouds[j];
        return "<span>"+name+" <b>"+(Number.isFinite(v) ? Math.round(v)+"%" : "—")+"</b></span>";
      });
      const info = i && !clouds.length ? (data.loadingRays ? "云量加载中…" : "云量缺测") : levels.join("");
      const northward = event.points[1].latitude > place.latitude;
      const direction = i === 1 ? "top" : (i === 0 ? !northward : northward) ? "bottom" : "top";
      return {direction,content:'<div class="mapCloud" data-sample="'+i+'"><strong>'+names[i]+'</strong>'+info+'</div>'};
    });
    if (lastMapKey === mapKey) {
      mapMarkers.forEach((marker,i)=>marker.setLabel(rayLabels[i]));
      return;
    }
    lastMapKey = mapKey;
    drawSamplingDiagram(container, event);
    mapMarkers = [];
    mountAmap(container, coordinates, ++mapGeneration);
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

  const mapStyle = () => document.documentElement.dataset.theme === "light"
    ? "amap://styles/whitesmoke" : "amap://styles/dark";
  function routeColors() {
    return document.documentElement.dataset.theme === "light"
      ? {strokeColor:"#1a716b",outlineColor:"#f8fffe"}
      : {strokeColor:"#8af2dc",outlineColor:"#194b4d"};
  }
  let sdkPromise, nativeMap, rayLine;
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
    const config = {
      key: import.meta.env.VITE_AMAP_WEB_KEY,
      serviceHost: import.meta.env.VITE_AMAP_SERVICE_HOST,
      securityJsCode: import.meta.env.VITE_AMAP_SECURITY_JS_CODE
    };
    if (!config.key) return;
    let host;
    try {
      const api = await loadAmap(config);
      if (container.hidden || generation !== mapGeneration) return;
      host = document.createElement("div");
      host.className = "nativeMap";
      container.append(host);
      nativeMap = new api.Map(host,{viewMode:"2D",mapStyle:mapStyle(),center:coords[0],zoom:8,scrollWheel:false});
      const markers = coords.map((position,i)=>new api.Marker({position,anchor:"center",content:'<div class="sample-pin'+(i ? "" : " origin")+'">'+["起","近","远"][i]+'</div>',label:rayLabels[i]}));
      mapMarkers = markers;
      rayLine = new api.Polyline({path:coords, ...routeColors(), strokeWeight:3,
        strokeStyle:"dashed",strokeDasharray:[4,3],isOutline:true,borderWeight:1});
      nativeMap.add([rayLine,...markers]);
      nativeMap.setFitView(markers,true,[108,66,88,66]);
    } catch {
      if (host) host.remove();
    }
  }

  forecast();
  return {
    selectMode(value) { mode = value; render(); },
    openCities,
    updateTheme() { nativeMap?.setMapStyle(mapStyle()); rayLine?.setOptions(routeColors()); },
    openMethod() { $("about").showModal(); },
    refresh: forecast
  };
}
