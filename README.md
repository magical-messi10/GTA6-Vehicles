# GTA6 车辆库 (GTA6 Vehicles)

一个面向《侠盗猎车手 VI》（Grand Theft Auto VI）玩家的中文车辆速查工具，帮助玩家快速查找游戏车辆及其现实车型原型。

## 功能特色

- **车辆检索**：按游戏车辆名称或现实原型查找。
- **品牌浏览**：查看游戏品牌及其对应的现实汽车品牌。
- **多条件筛选**：根据车辆类型等信息缩小查找范围。
- **个人侧栏**：查看已收藏的车辆，并打开车辆对比面板。
- **响应式界面**：适配手机和电脑，支持浅色、深色主题。

## 项目结构

| 文件或目录 | 内容 |
| --- | --- |
| `index.html` | 顶栏、筛选区、详情抽屉等页面结构 |
| `styles/base.css` | 基础界面、移动端布局及 iOS 风格 |
| `styles/sunset.css` | 默认皮肤「罪城」的霓虹配色、滚动背景及组件样式 |
| `styles/los-santos.css` | 「洛圣都」的美钞绿强调色 |
| `styles/navigation.css` | 顶栏、皮肤选择器和个人侧栏 |
| `styles/brand-logos.css` | 品牌 Logo 路径及对齐规则 |
| `js/app.js` | 检索、筛选、展开、对比、车库和详情 |
| `js/skin.js` | 皮肤切换与偏好保存 |
| `data/vehicles.json` | 车辆资料和品牌名称 |
| `data/vehicle-media.json` | 车图路径、尺寸、署名和卡片色值 |
| `data/brands.json` | 品牌 Logo 对应关系 |
| `data/references.json` | 资料来源和改装店信息 |
| `assets/` | 车图、游戏品牌 Logo、现实品牌 Logo 及页面素材 |

在项目根目录运行 `python -m http.server 8000` 后，打开 `http://localhost:8000` 预览。修改源码后刷新即可。

游戏品牌图标的版本、文件出处和核对记录见 [GTA VI 游戏品牌标志来源](assets/logos/vi/SOURCES.md)。

详情页车辆相册中的 WebP 展示图取自 GTA Wiki 收录的 GTA VI 素材。每张图的来源记录在 `data/vehicle-media.json`，也可从大图预览打开 GTA Wiki 的源文件。游戏素材版权归 Rockstar Games 和 Take-Two Interactive 所有。 [GTA Wiki](https://gta.wiki/)

## 说明

本项目是非官方玩家制作的资料工具，信息可能随游戏版本及资料更新而变化，仅供参考。

本项目与 Rockstar Games、Take-Two Interactive 无关联。相关游戏名称、商标及第三方品牌素材的权利归各自权利人所有。
