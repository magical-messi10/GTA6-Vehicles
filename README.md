# GTA6 车辆库 (GTA6 Vehicles)

基于单文件 HTML 的 GTA6 车辆速查工具，包含车辆检索、品牌筛选、车辆对比、性能信息和深浅色主题。

## 现用素材

- [官方分类版 3.0 工作簿](<GTA6车辆数据_官方分类版3.0.xlsx>)。车辆字段另有 [JSON](data/vehicles.json)，包含 286 辆车。
- [高清离线车辆图片包](<gta6_vehicle_images_hd_offline_pack(1).zip>)。包含原始图库清单及 281 张 WebP。
- [现版车标包](gta6_brand_logos_current.zip)。内有 113 个游戏和现实品牌车标、VI 顶栏标识及文件索引。

## 部署

网站入口：`index.html`。CSS、JavaScript、车辆数据以及品牌 Logo 已内嵌在该文件中，无需构建工具、Node.js 或独立服务器。

### Cloudflare Pages

1. 在 Cloudflare → Workers & Pages 中创建 Pages 项目，选择 **Connect to Git**，授权并选择本仓库。
2. 将生产分支设为 `main`。
3. Framework preset 选择 `None`，Build command 留空，Build output directory 设为 `/`（项目根目录，具体以控制台支持的填写方式为准）。
4. 部署后对 `main` 分支提交更新，Pages 会自动部署。

## 说明

本项目为非官方玩家资料工具，与 Rockstar Games 或 Take-Two Interactive 无关联。游戏名称、商标及相关素材权利归各自权利人所有。
