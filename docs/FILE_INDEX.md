# 文件索引 / File Index

更新：2026-12-09。**当前手工维护**；每次工作结束与 HANDOFF 同步更新。自动生成 + CI 同步检查仍为后续任务，脚本尚不存在。

范围：全部项目文件；不列 Git 内部元数据（`.git`）、编辑器本地状态或被忽略的 node_modules/dist/测试输出。当前共 **33 个文件**，包含 Phase 1 指板纵切的源码、配置、测试、锁文件与原创图标；无 LICENSE。

本轮逐项对照实际文件和索引链接；文档检查方式与交付状态见 [HANDOFF](HANDOFF.md)。截图仅保存在会话目录，不列作仓库文件。

## 当前目录 / Current Directories

| 目录 | 一句话说明 |
|---|---|
| [仓库根目录](../) | 项目入口、跨 AI 规则与忽略配置 |
| [docs](./) | 愿景、研究、设计、内容草案、路线与交接文档 |
| [docs/decisions](decisions/) | 记录已确认选型、背景、备选与后果的 ADR |
| [src](../src/) | React 应用入口与已实现模块 |
| [src/theory](../src/theory/) | 无 DOM 的标准调弦/音名映射 |
| [src/practice](../src/practice/) | 练习出题、首次作答与计数 |
| [src/ui](../src/ui/) | 双语指板练习页与移动优先样式 |
| [src/i18n](../src/i18n/) | i18next 配置与 zh/en JSON 资源 |
| [tests](../tests/) | 生产预览的移动/桌面 Chromium 流程 |
| [public](../public/) | 原创 PWA 与 Apple 主屏幕图标 |

## 当前文件 / Current Files

| 文件 | 一句话说明 |
|---|---|
| [README.md](../README.md) | 项目简介、指板纵切状态、真实命令与文档导航 |
| [AGENTS.md](../AGENTS.md) | 所有 AI 工具的阅读顺序、阶段边界、真实命令与协作约定 |
| [CLAUDE.md](../CLAUDE.md) | 单行指向 AGENTS 的兼容入口 |
| [.gitignore](../.gitignore) | Node/Vite、系统、编辑器和敏感/本地数据忽略规则 |
| [.github/workflows/pages.yml](../.github/workflows/pages.yml) | 推送 `yizu-degi-phase-one-fretboard` 时测试、构建并部署 GitHub Pages |
| [docs/VISION.md](VISION.md) | 产品定位、竞品差距假设与功能愿景 |
| [docs/RESEARCH.md](RESEARCH.md) | 技术约束、外部参考数据、许可证、来源与待核实项 |
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | 已实现指板边界、PWA 策略与后续音频信号链 |
| [docs/ROADMAP.md](ROADMAP.md) | Phase 0–4 的范围、状态、验收与待确认事项 |
| [docs/decisions/ADR-0001-web-first.md](decisions/ADR-0001-web-first.md) | Web 优先、后续可选原生音频壳的决定 |
| [docs/decisions/ADR-0002-tech-stack.md](decisions/ADR-0002-tech-stack.md) | 已选技术栈、备选与复用边界 |
| [docs/CONTENT_GUIDE.md](CONTENT_GUIDE.md) | JSON 数据草案、原创例子、内容校验与版权规则 |
| [docs/FILE_INDEX.md](FILE_INDEX.md) | 本索引及后续自动生成约定 |
| [docs/HANDOFF.md](HANDOFF.md) | 当前实现、复现结果、未验收项、本地未推送状态与接力清单 |
| [package.json](../package.json) | Node/npm 范围、实际命令与直接依赖 |
| [package-lock.json](../package-lock.json) | npm 可复现的精确依赖树 |
| [tsconfig.json](../tsconfig.json) | strict TypeScript 与边界检查配置 |
| [vite.config.ts](../vite.config.ts) | React、Vitest、项目子路径与 PWA 缓存配置 |
| [playwright.config.ts](../playwright.config.ts) | 移动/桌面 Chromium 与生产预览测试配置 |
| [index.html](../index.html) | Web 入口、viewport、主题与 Apple 图标 |
| [src/main.tsx](../src/main.tsx) | React/i18n/CSS 初始化 |
| [src/theory/fretboard.ts](../src/theory/fretboard.ts) | 标准调弦 MIDI、音名/等音、正确位置纯函数 |
| [src/theory/fretboard.test.ts](../src/theory/fretboard.test.ts) | 空弦/十二品/跨弦/等音与边界测试 |
| [src/practice/session.ts](../src/practice/session.ts) | 首次作答计数与非重复下一题 |
| [src/practice/session.test.ts](../src/practice/session.test.ts) | 正误判分、重复回答与换题测试 |
| [src/i18n/index.ts](../src/i18n/index.ts) | zh/en i18next 初始化 |
| [src/i18n/zh.json](../src/i18n/zh.json) | 中文界面资源 |
| [src/i18n/en.json](../src/i18n/en.json) | 英文界面资源 |
| [src/ui/App.tsx](../src/ui/App.tsx) | 指板题目、答题/语言/焦点与离线更新反馈 |
| [src/ui/styles.css](../src/ui/styles.css) | 移动横滚指板、触控目标与非颜色反馈 |
| [tests/practice.spec.ts](../tests/practice.spec.ts) | 键盘/语言/正误、布局及 manifest/缓存离线流程 |
| [public/icon-192.png](../public/icon-192.png) | 原创 192 px PWA 图标 |
| [public/icon-512.png](../public/icon-512.png) | 原创 512 px PWA/maskable 图标 |
| [public/apple-touch-icon.png](../public/apple-touch-icon.png) | 原创 180 px Apple 主屏幕图标 |

计划中的目录见 [AGENTS](../AGENTS.md)；不要把规划目录列成现有文件。正式建立生成工具时，仍需维护每项的一句话用途和明确的排除规则。
