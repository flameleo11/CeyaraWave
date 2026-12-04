# CeyaraWave · 唤醒语音波形编辑器

一个可离线运行的浏览器波形调试工具：上方实时显示音源的频谱柱状波形，下方以滚动方式回放最近的包络历史。
右侧面板可实时调参，满意后导出 JSON 配置，再用零依赖的 **WaveSDK** 接入任意网页。

[主页](https://flameleo11.github.io/CeyaraWave/site/) ·
[接入文档](https://flameleo11.github.io/CeyaraWave/site/docs.html) ·
[在线编辑器](https://flameleo11.github.io/CeyaraWave/index.html) ·
[GitHub](https://github.com/flameleo11/CeyaraWave) ·
[Gitee](https://gitee.com/flameleo11/wave-editor)

> 许可：**Apache-2.0**（可商用、可闭源集成）｜ 定制开发、专属技术支持：**flameleo11@163.com**

<!-- 截图位：把编辑器截图放到 doc/screenshot-live.png 后，取消下一行注释即可 -->
<!-- ![实时与历史波形](doc/screenshot-live.png) -->

> 截图位待补充：编辑器界面（实时频谱 + 历史滚动 + 右侧参数面板）。

---

## 功能

- **双波形联动**：实时频谱（live）与历史滚动（history）共用同一个音源，上面看当下，下面看趋势。
- **可视化调参**：柱数、柱宽、圆角、灵敏度、起振/回落、峰值帽、频段映射、倒影、发光、网格等即时生效。
- **历史波形多形态**：心电图、录音柱、条形滚动、面积声纹、镜像条带、点阵、平滑折线。
- **配置即产物**：一键保存 `{ live, history, savedAt }` JSON，或直接复制到剪贴板。
- **多种音源**：麦克风、测试音、扫频、节拍、系统声音、本地音乐。
- **零依赖 SDK**：单个 UMD 文件，浏览器全局 `WaveSDK`，无构建步骤。
- **悬浮 / 透明 / 拖拽**：`overlay` 配置或实例方法即可把波形变成可拖动、可锁定、半透明的桌面挂件。
- **自适应尺寸**：跟随容器变化，按设备像素比缩放（默认上限 2 倍）。

## 快速开始

```bash
# 在仓库根目录
npm start
# 打开 http://localhost:4322/
```

等同 `node server.js`。项目没有第三方依赖，无需 `npm install`；端口可用 `PORT` 环境变量覆盖。
麦克风与系统声音需要安全上下文，请使用 `localhost` 而不是局域网 IP。

## SDK 接入摘要

```html
<script src="./sdk/wave-sdk.js"></script>
<canvas id="wave" style="width:100%;height:180px"></canvas>
<script>WaveSDK.mount('#wave', { config: './wave-config.json' });</script>
```

```js
const inst = WaveSDK.mount('#wave', {
  config: './wave-config.json', // 字符串 URL 或配置对象
  part: 'live',                 // 'live' | 'history'，默认 'live'
  mode: 'idle',                 // 'idle' | 'audio'
  audio: null,                  // MediaStream | HTMLMediaElement | AnalyserNode | AudioContext
  autoResize: true,
  pixelRatioCap: 2,
  overlay: {                    // 可选：悬浮 / 透明 / 拖拽
    floating: true,             // 固定悬浮
    draggable: true,            // 可拖动
    locked: false,              // 锁定位置
    opacity: 0.85,              // 整体透明度
    transparent: false,         // 透明底板
    width: 320, height: 150, x: 80, y: 80
  }
});

await inst.ready;
inst.setConfig('./other-config.json');
inst.setAudio(micStream);       // 传 null 恢复 idle
inst.pushHistory(0.4);          // history 专用，0~1
inst.setOpacity(0.6);
inst.setLocked(true);           // 锁定 / 解锁悬浮位置
inst.destroy();

WaveSDK.defaults;               // { live, history }
```

- 一个实例只画一种波形：`part: 'live'` 或 `'history'`；SDK 不生成任何按钮/外框，可直接放进任意有宽高的容器（卡片、弹窗、聊天气泡）。示例见 `examples/embed.html`。
- live 支持麦克风、网页声音（`getDisplayMedia`）、`<audio>` 元素、本地音频文件或已有 `AnalyserNode`，见文档「音频驱动方式」。
- history 由业务代码按时间调用 `pushHistory(value)` 驱动，适合音量、电平或任意监控指标。

## 配置导出

1. 在编辑器里调好参数；
2. 点击「保存」写入 `output/wave-config-YYYYMMDD-HHmmss.json`，或点击「复制」拿到 JSON；
3. 把文件放到项目里（例如 `wave-config.json`），挂载时通过 `config` 传入即可。
4. 想先在本地验证：`npm start` 后打开 `http://localhost:4322/examples/sdk-demo.html`，可下拉选择已保存的配置、选择本地 JSON，或直接把导出的文件拖进页面。
5. 无按钮的单波形嵌入对照示例：`http://localhost:4322/examples/embed.html`。

```json
{
  "live": { "barCount": 64, "gain": 1.8, "colorTop": "#7dd3fc", "colorBottom": "#6366f1" },
  "history": { "type": "ecg", "speed": 180, "gain": 2.4, "color": "#4ade80" },
  "savedAt": "2026-12-04T00:00:00.000Z"
}
```

字段完整说明见[接入文档 · 配置字段表](https://flameleo11.github.io/CeyaraWave/site/docs.html#config)。

## 目录结构

```
CeyaraWave/                    # 仓库根目录（本地目录 tools/wave-editor）
├─ index.html                  # 编辑器（界面、绘制、交互）
├─ server.js                   # 零依赖静态服务 + 配置/音频接口
├─ package.json                # npm start / homepage
├─ default-config.json         # 编辑器「重置」使用的默认基线
├─ sdk/
│  ├─ wave-sdk.js              # 零依赖 UMD SDK（浏览器全局 WaveSDK）
│  └─ sample-config.json       # 示例配置
├─ examples/
│  ├─ embed.html               # 无按钮的单波形嵌入示例
│  ├─ float-demo.html          # 悬浮 / 透明 / 拖拽 / 锁定演示
│  └─ sdk-demo.html            # SDK 演示页（麦克风/网页声音/音频文件）
├─ site/                       # 项目主页与文档（静态站点）
│  ├─ index.html
│  ├─ docs.html
│  ├─ sitemap.html
│  ├─ robots.txt / sitemap.xml / llms.txt / humans.txt
│  └─ assets/ (site.css, docs.js)
├─ doc/                        # 开发设计说明
├─ audio/                      # 测试音乐（默认忽略）
├─ output/                     # 导出的配置（默认忽略）
└─ .github/workflows/pages.yml # GitHub Pages 部署
```

## 文档与主页

- 站点主页：<https://flameleo11.github.io/CeyaraWave/site/>
- 接入文档：<https://flameleo11.github.io/CeyaraWave/site/docs.html>
- 站点地图：<https://flameleo11.github.io/CeyaraWave/site/sitemap.html>
- 文档支持本地搜索：输入中文或英文关键字即可筛选章节，<kbd>/</kbd> 聚焦搜索框。

## 作者与许可

- 作者：**flameleo11**（[GitHub](https://github.com/flameleo11)）
- 开源许可：**Apache License 2.0**，详见 [LICENSE](LICENSE)。允许商用、闭源集成、修改与再分发；使用时请保留版权与许可声明。
- 商业服务：**定制开发、专属技术支持、高级功能插件、商业授权**，请联系 **flameleo11@163.com**。
- 说明：开源版不限制闭源商用；商业合作面向需要定制、SLA 或专属支持的企业，属于可选的增值服务。
- 更新：2026-12
