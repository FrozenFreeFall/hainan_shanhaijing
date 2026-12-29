# 三亚鳌大线

![鳌山步道、大小洞天与金顶的三维全景](三亚鳌大线-全景.jpg)

用 Edge 或 Chrome 打开 [index.html](index.html) 即可交互查看。单独复制 [三亚鳌大线-离线.html](三亚鳌大线-离线.html) 也能使用，约 72 MB，包含地形、卫星图、周边地名及全部沿途影像。无需运行服务器，浏览器需要支持 WebGL。只有主动选择「在线近景」才会联网查看当前区域的高清卫星图。

## 怎样看这条环线

- **播放与定位**　左下角播放。默认按水平距离回放，1× 约两分钟。可选全景、无人机跟随、第一人称、第三人称、跟随环绕和自由视角。点选路线或拖动底部剖面定位。空格播放或暂停，左右键移动 50 米，按住 Shift 每次移动 500 米。Home、End 定位首尾，R 返回全景。
- **三维视角**　左键拖动平移，Ctrl 加左键拖动可旋转或调整俯仰角，滚轮缩放。触屏单指平移、双指缩放或旋转。点击路标后按右侧「环绕」，可绕该点观察一周。单击指北针可转向北方。
- **图层与周边**　在地形、卫星、等高线之间切换。地形默认放大 1.55 倍，在图层中可调回 1 倍。等高线每 25 米一条，100 米加粗。图层中还可显示照片标记、按坡度着色或按原记录时间回放。高德周边收录 17 个景点、村镇、设施及交通地名，按水平直线距离排序，定位仅供参考。
- **路标与影像**　全景中起终点合并显示，展开「环线路标」可分别定位。列表共 16 项，含小月湾、试剑峰石刻、金顶路牌、金顶附近等。打开「沿途影像」可按时间浏览 71 张照片和 1 段视频，视频在第 24 项，点击播放。Esc 退出影像查看，地图保留拍摄位置。
- **分段复盘**　右上角报告图标可打开六段回顾。点击段落起终点返回对应位置，或点击现场影像查看大图。里程和时间由各段首末定位点计算。

## 怎样理解数据

| 记录项目 | 数值 |
| --- | --- |
| 两步路导出统计 | 16.501 公里，爬升 851.47 米，下降 847.31 米，含暂停 8 小时 2 分 6 秒 |
| 首末定位 | 2026 年 12 月 19 日 09:23:23 至 17:25:27，北京时间。首末相距约 17 米 |
| 剖面与回放 | 1,464 个点，逐段水平距离合计 16.199 公里，与应用汇总相差约 302 米 |
| 最高记录 | 3.178 公里处，设备海拔 396.51 米 |
| 小月湾 | 8.804 公里处，设备海拔 −12.44 米，海岸负值可能受测高误差影响 |
| 金顶附近 | 10.111 公里处，第二次爬升的局部高点，设备海拔 242.59 米 |

底部**金色实线**保留设备记录，**青色虚线**叠加地形模型高度，点击「地形对照」即可切换。首段有 61 个点的设备读数低于模型超过 100 米，最大相差约 269 米。模型包含树冠等地物。原始分段升降、坡度及负海拔读数都需要结合这一差异来看。金顶附近的位置结合 48 号路牌、局部高点与高德地名推定。影像和路线记录反映拍摄当天的情况，不能据此确定现时通行条件。

## 资料与维护

- 原始两步路 KMZ 保存在 `original/`，现场影像和轨迹数据由 `tools/track.py` 从该文件提取。详见[轨迹核对](轨迹核对.md)。原件可能包含记录者信息，离线页也保留照片、视频原声和定位，分享时请留意隐私。
- 主地形为 [Copernicus DEM GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)，原始分辨率约 30 米，详见[地形数据说明](地形数据说明.md)。[卫星底图](影像说明.md)取自 2026 年 1 月 11 日的 Sentinel-2C，约 10 米分辨率，早于本次记录。
- 高德周边使用地名查询结果，经本项目的局部坐标换算后保存在 `assets/places.js`。地名点未参与原始轨迹或地形计算。可参阅景区的[金顶介绍](https://www.sanyapark.com/news/shownews.php?id=1223)和[石刻介绍](https://www.sanyapark.com/about/show.php?id=122)。
- 可选[在线近景](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9)使用 Esri World Imagery，播放中或断网时显示本地卫星底图。Powered by Esri. Sources: Esri, Vantor, Earthstar Geographics, and the GIS User Community.
- 交互页面采用本地 Three.js 0.160.0，[许可证](vendor/three.LICENSE.txt)与库一同存放。
- 修改源文件后，在本目录运行 `python tools/offline.py` 重新生成单文件。装有 Node.js、Playwright、Edge 或 Chromium 时，可运行 `node tools/navigation.cjs` 测试地图操作，用 `node tools/viewer-test.cjs` 检查两个版本的回放、断网媒体、地形差异、分段和小屏布局。可用环境变量 `BROWSER_PATH` 指定浏览器。

Contains modified Copernicus Sentinel data 2026

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved
