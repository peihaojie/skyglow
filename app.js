"use strict";
const $ = id => document.getElementById(id);
const defaultPlace = {name:"深圳 · 默认地点", latitude:22.5431, longitude:114.0579};
let place = defaultPlace, data = null, mode = "sunset", day = 0, request = 0, searchId = 0;
try {
  const saved = JSON.parse(localStorage.getItem("skyglow-place"));
  if (saved && saved.name !== "杭州 · 默认地点" && typeof saved.name === "string" && !saved.name.startsWith("我的位置 · ") && Number.isFinite(saved.latitude) && Number.isFinite(saved.longitude)) place = saved;
} catch {}
const labels = ["高云量","中云量","低云量","降水概率","能见度","气温","相对湿度","露点","10 米风速","阵风","总云量","海平面气压"];
function localTime(seconds, options) {
  return new Intl.DateTimeFormat("zh-CN",{timeZone:data.timezone,...options}).format(seconds*1000);
}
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
  $("event").textContent = Number.isFinite(times[day]) && times[day]>0 ? (evening?"日落 ":"日出 ")+localTime(times[day],{hour:"2-digit",minute:"2-digit",hourCycle:"h23"})+" · "+data.timezone : "暂无当地日出或日落时刻";
  $("days").replaceChildren();
  for(let i=0;i<3;i++){
    const btn=document.createElement("button"), value=document.createElement("b");
    btn.className="row";btn.disabled=!data;btn.setAttribute("aria-pressed",String(i===day));
    btn.textContent=["今天","明天","后天"][i]+(data?"　"+localTime(data.daily.time[i],{month:"numeric",day:"numeric"}):"");
    const dailyScore=data?glowScore(sampleEvent(data.hourly,times[i]), (data.rays.get(times[i]) || {}).points):null;
    if (dailyScore !== null) btn.style.setProperty("--level", dailyScore + "%");
    value.textContent=dailyScore===null?"—":dailyScore+" 分";btn.append(value);
    btn.onclick=()=>{day=i;render();$("days").children[i].focus()};$("days").append(btn);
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
  place=next;data=null;day=0;render();
  $("status").textContent="正在获取当地预报…";
  try{
    const result=await json("https://api.open-meteo.com/v1/forecast",{latitude:place.latitude,longitude:place.longitude,hourly:fields.join(","),daily:"sunrise,sunset",timezone:"auto",timeformat:"unixtime",forecast_days:4});
    if(version!==request)return;
    if(!result.hourly || !result.hourly.time.length || !result.daily || result.daily.time.length<3 || !result.daily.sunset || !result.daily.sunrise)throw Error();
    result.rays = planRays(result, next);
    result.loadingRays = true;
    data=result;render();
    try{localStorage.setItem("skyglow-place",JSON.stringify(place))}catch{}
    $("status").textContent="获取于当地 "+localTime(Date.now()/1000,{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
    try { await loadRayClouds(result) } catch { /* Keep the usable local forecast. */ }
    if (version !== request) return;
    result.loadingRays = false;
    render();
  }catch(error){
    if(version!==request)return;
    data=null;render();$("status").textContent=error.message==="429"?"请求过于频繁，请稍后刷新。":"天气数据暂时无法获取，请检查网络后刷新。";
  }
}
document.querySelectorAll("[data-mode]").forEach(btn=>btn.onclick=()=>{
  mode=btn.dataset.mode;document.body.dataset.mode=mode;document.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",String(b===btn)));render();
});
$("method").onclick=()=>$("about").showModal();
$("choose").onclick=()=>{
  $("query").value="";
  $("cities").showModal();
  suggestCities();
  $("query").focus();
};
document.querySelectorAll(".close").forEach(btn=>btn.onclick=()=>btn.closest("dialog").close());
$("retry").onclick=()=>forecast();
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
    btn.textContent = name;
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
  matches.sort((a,b)=>a.rank-b.rank || a.name.length-b.name.length);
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
forecast();
