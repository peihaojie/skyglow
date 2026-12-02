# 云候 Skyglow

云候是一个朝霞和晚霞观赏条件预报网站。选择城市后，默认加载观测地当天的预报，点选明天或后天可加载对应日期。逐小时云量按当地时间展示，朝霞为 00:00–12:00，晚霞为 12:00–23:00，同一天的两个时段共用一份数据。页面沿日出或日落方位在 35 和 100 公里处取样，辅助判断远处云层对观赏条件的影响。

指数根据天气模型预报估算，权重尚未通过实地观测校准。天空配图为 AI 示意图。

## 本地开发

项目使用 uni-app、Vue 3 和 Vite。使用 Node.js 22。

```sh
npm ci
npm run dev
npm run build:web
```

页面入口是 `src/pages/index/index.vue`，页面注册和应用配置分别在 `src/pages.json` 和 `src/manifest.json`。天气评分算法在 `src/lib/model.js`。

## H5 发布

`npm run build:web` 的静态产物位于 `dist/build/skyglow`，可部署到站点子目录。GitHub Pages 工作流会在推送 `main` 后构建并部署。首次使用时，在仓库的 **Settings → Pages** 中将发布源设为 **GitHub Actions**。

## 高德地图

复制 [`.env.example`](.env.example) 为 `.env.local`，按需填写高德地图配置。GitHub Pages 构建可从仓库的 Actions 变量读取以下两项。修改后重新启动开发服务器或重新打包。

```dotenv
VITE_AMAP_WEB_KEY=
VITE_AMAP_SERVICE_HOST=
```

本地直连可配置 `VITE_AMAP_SECURITY_JS_CODE`。Vite 会将这些变量写入前端产物。公开部署时填写 Web Key 和安全代理地址，将 `VITE_AMAP_SECURITY_JS_CODE` 设为空，并把安全密钥保存在代理端。未配置 Web Key 时，页面显示取样方位示意图。

## 数据来源

- 天气预报来自 Open-Meteo，数据以 CC BY 4.0 提供。[Open-Meteo](https://open-meteo.com/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 地名索引来自 GeoNames 和和风天气。[GeoNames](https://www.geonames.org/) · [和风天气城市列表](https://github.com/qwd/LocationList)
- 地图底图由高德地图提供。[高德地图](https://www.amap.com/)

## 开源许可

云候原创代码和文档采用 [MIT 许可](LICENSE)。第三方依赖、数据和素材适用各自的条款。

- 仓库中的 Leaflet 1.9.4 使用 BSD 2-Clause 许可。[Leaflet 许可](vendor/leaflet/LICENSE)
- 内置城市索引整理自和风天气城市列表，适用上游条款。[和风天气 LocationList](https://github.com/qwd/LocationList)

© 2026 海色灏茫
