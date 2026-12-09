# ADR-0002：技术栈与复用边界 / Technology Stack

- 日期 / Date：2026-12-09
- 状态 / Status：已接受；Phase 1 已用依赖（含 pitchy 4.1.0、Dexie 4.4.7 用于本地练习统计）已安装并锁定，其余按需
- 相关：[ADR-0001](ADR-0001-web-first.md)、[ARCHITECTURE](../ARCHITECTURE.md)、[RESEARCH](../RESEARCH.md)

## 背景 / Context

需要兼顾移动 PWA、桌面声卡、指板/理论、谱例、练耳和真实弹奏反馈，同时可交给另一台设备上的 MiniMax Code 开发。代码、理论和内容不能紧耦合到某个 UI 或平台，以免后续原生音频迁移必须重做全部内容。

Phase 0 只形成文档；后续明确授权了 Phase 1 指板纵切，不代表一次性实现所有选型。

## 决定 / Decision

| 领域 | 选择与职责 |
|---|---|
| UI / 类型 / 构建 | React + TypeScript strict + Vite |
| PWA / 发布 | vite-plugin-pwa + GitHub Pages |
| 理论 | tonal；用纯函数边界封装领域规则 |
| 谱面 / Tab | alphaTab；以适配器连接 JSON 教学内容与谱面格式 |
| 音频 | Web Audio + AudioWorklet；必要时 Tone.js 辅助调度/音源 |
| 单音 | pitchy；已选 McLeod 路线 |
| 多音 / 和弦 | `@spotify/basic-pitch` 的转录结果，外加领域和弦推断与评分 |
| 存储 | IndexedDB + Dexie |
| i18n | i18next；zh/en |
| 测试 | Vitest（理论/内容/判分等）+ Playwright（关键 Web 流程） |

采用 content / theory / audio / practice / UI / i18n / storage 的职责分层。JSON 内容格式带版本与稳定 ID；理论层不依赖 DOM、React、设备或数据库。单音/和弦识别读取干声，效果处理在独立湿声路径。

NAM / nam-web 留在 Phase 3 音色评估中，不是脚手架必须加入的组件；具体版本、TFJS 后端、模型缓存和体积需要 spike 与许可证核实。

2026-12-09 最小实现使用 React 19.3.1、TypeScript 7.0.2、Vite 8.4.2、vite-plugin-pwa 2.0.0、i18next 27.2.11、react-i18next 18.0.3、Vitest 5.1.2、Playwright 1.65.2，准确传递依赖见根目录 lockfile。支持 Node 24.x / npm 11.x，本轮验证 24.24.0 / 11.21.3。未用的 tonal、alphaTab、音频/存储库不预装；简单标准调弦/半音映射用纯函数，不替代后续 tonal 调性理论选型。当前图标为项目原创，无第三方媒体资源。

2026-12 理论模块轮新增：`tonal` 6.19.1（MIT，仅在 `src/theory` 使用）与 `@coderline/alphatab` 1.9.0（MPL-2.0，未修改源码，仅在 `src/ui/AlphaTabScore.tsx` 动态加载用于显示六线谱；不使用其播放器/worker/soundfont）。alphaTab 包内的 Bravura 字体（SIL OFL 1.1，许可证文件随包位于 `node_modules/@coderline/alphatab/dist/font/`）被打包进构建产物；GitHub Pages 部署即公开分发：`public/third-party-notices.txt`（页脚链接）提供 alphaTab MPL-2.0 说明与源码地址、Bravura OFL 1.1 全文；alphaTab 1.9.0 只在超过 10 小节或超过 2 个音轨的谱面上自动绘制“♪ alphaTab.net”署名（当前乐句均更短，故不显示）；以后加入更长谱面时该署名会出现，不得隐藏、遮盖或裁切。未使用 Vite 插件 `@coderline/alphatab-vite`（未安装），改用 `smuflFontSources` + Vite `?url` 导入字体。播放用自写 Web Audio 合成器，未引入 Tone.js。

## 备选方案 / Alternatives

| 备选 | 考量 | 当前处理 |
|---|---|---|
| 自写所有理论规则与谱面渲染 | 可完全定制，但重复基础工作、维护成本高 | 用 tonal/alphaTab，保留领域边界与测试 |
| YIN 单音算法 | 与 McLeod 一样是研究候选，实际表现取决于实现与输入 | 先 pitchy；若实测需要再比较，不预设谁更准确 |
| 色度模板和弦匹配 | 可能更轻，但不同转位、音色、噪声与多解要处理 | 保留为验证备选，不宣称优于 Basic Pitch |
| 单一音频框架包办全部处理 | 上手方便，但可能隐藏延迟、生命周期和性能控制 | Web Audio/AudioWorklet 为基础，Tone.js 按需 |
| 原生优先 | 深度音频能力更强，但与当前平台决定和分发条件不符 | 按 ADR-0001 暂缓 |

## 后果 / Consequences

正面：类型约束与单元测试利于理论正确性；内容可独立维护；浏览器生态便于跨系统开发与 AI 交接；未来原生可复用内容和理论语义。

代价与验证：

- Basic Pitch 是多音转录基础，不是直接输出教学判分的实时和弦 SDK。准确率、窗口延迟、启动时间和手机内存必须实测。
- alphaTab 为 MPL-2.0、pitchy 为 0BSD；不能把整套依赖统称为 MIT。确认具体发行包与传递依赖，并满足修改/分发义务。
- IndexedDB 不提供跨设备同步；浏览器清理数据可能丢失记录。备份/导出随实际功能设计。
- Playwright 的浏览器覆盖不能替代真实 iPhone Safari 或目标声卡测试。
- GitHub Pages 是静态站点，要处理项目子路径与 PWA 缓存升级，不能在前端存密钥。
- 后续新增依赖需核实、锁定并更新 AGENTS/HANDOFF，不把本轮版本与平台检查推广为音频性能结论。安装有传递依赖 glob 11.1.0 的 deprecated 提示，未为本轮任务擅自覆盖依赖树；后续工具升级时核对。

任何换栈或改变“识别走干声”等关键边界的决定都需更新 ADR；不要为单次生成方便而破坏模块隔离。
