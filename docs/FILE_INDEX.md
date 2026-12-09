# 文件索引 / File Index

更新：2026-12-09（理论模块轮）。**当前手工维护**；每次工作结束与 HANDOFF 同步更新。自动生成 + CI 同步检查仍为后续任务，脚本尚不存在。

范围：全部 Git 跟踪文件；不列 `.git`、编辑器本地状态、被忽略的 node_modules/dist/测试输出或本机临时测试配置。当前共 **71 个文件**（与 `git ls-files` 逐项核对）；无 LICENSE。截图仅保存在会话目录，不列作仓库文件。

## 当前目录 / Current Directories

| 目录 | 一句话说明 |
|---|---|
| [仓库根目录](../) | 项目入口、跨 AI 规则与构建/测试配置 |
| [docs](./) | 愿景、研究、设计、内容规范、路线与交接文档 |
| [docs/decisions](decisions/) | 已确认选型的 ADR |
| [src](../src/) | React 应用入口与各模块 |
| [src/theory](../src/theory/) | 无 DOM 的音高、音阶、和弦、调与 Tab 纯函数 |
| [src/content](../src/content/) | 原创教学 JSON 与加载时校验器 |
| [src/audio](../src/audio/) | 仅输出：播放计划与 Web Audio 合成器（无麦克风） |
| [src/practice](../src/practice/) | 各测验的出题、判分与可注入随机数 |
| [src/ui](../src/ui/) | 导航、各模块页面、指板组件与样式 |
| [src/i18n](../src/i18n/) | i18next 配置与 zh/en 资源 |
| [tests](../tests/) | 生产预览上的移动/桌面 Chromium E2E |
| [public](../public/) | 原创 PWA 与 Apple 主屏幕图标 |

## 当前文件 / Current Files

| 文件 | 一句话说明 |
|---|---|
| [README.md](../README.md) | 项目简介、当前模块状态、命令与文档导航 |
| [AGENTS.md](../AGENTS.md) | 所有 AI 工具的阅读顺序、阶段边界、命令与协作约定 |
| [CLAUDE.md](../CLAUDE.md) | 单行指向 AGENTS 的兼容入口 |
| [.gitignore](../.gitignore) | Node/Vite、系统、编辑器和敏感/本地数据忽略规则 |
| [docs/VISION.md](VISION.md) | 产品定位、竞品差距假设与功能愿景 |
| [docs/RESEARCH.md](RESEARCH.md) | 技术约束、外部参考、许可证与待核实项 |
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | 已实现分层、PWA 缓存策略与后续音频信号链 |
| [docs/ROADMAP.md](ROADMAP.md) | Phase 0–4 范围、各模块状态与验收 |
| [docs/decisions/ADR-0001-web-first.md](decisions/ADR-0001-web-first.md) | Web 优先、后续可选原生音频壳的决定 |
| [docs/decisions/ADR-0002-tech-stack.md](decisions/ADR-0002-tech-stack.md) | 技术栈、已装版本、alphaTab/字体许可义务 |
| [docs/CONTENT_GUIDE.md](CONTENT_GUIDE.md) | 已实现内容 JSON 格式与校验、草案与版权规则 |
| [docs/FILE_INDEX.md](FILE_INDEX.md) | 本索引 |
| [docs/HANDOFF.md](HANDOFF.md) | 当前实现、验证结果、未验收项、合并风险与接力清单 |
| [package.json](../package.json) | Node/npm 范围、命令与直接依赖（含 tonal、alphaTab） |
| [package-lock.json](../package-lock.json) | npm 可复现的精确依赖树 |
| [tsconfig.json](../tsconfig.json) | strict TypeScript 配置 |
| [vite.config.ts](../vite.config.ts) | React、Vitest、子路径与 PWA 预缓存（含 woff2、排除 alphaTab worker） |
| [playwright.config.ts](../playwright.config.ts) | 移动/桌面 Chromium 与 4173 生产预览测试配置 |
| [index.html](../index.html) | Web 入口、viewport、主题与 Apple 图标 |
| [src/main.tsx](../src/main.tsx) | React/i18n/CSS 初始化 |
| [src/theory/fretboard.ts](../src/theory/fretboard.ts) | 标准调弦 MIDI、音名/等音与位置纯函数 |
| [src/theory/fretboard.test.ts](../src/theory/fretboard.test.ts) | 空弦/十二品/跨弦/等音与边界测试 |
| [src/theory/neck.ts](../src/theory/neck.ts) | 根音列表、指板音级映射、MIDI→频率等共享工具 |
| [src/theory/scales.ts](../src/theory/scales.ts) | 14 种音阶、级数、CAGED/3NPS 指型计算 |
| [src/theory/scales.test.ts](../src/theory/scales.test.ts) | 音阶拼写、级数与指型覆盖测试 |
| [src/theory/chords.ts](../src/theory/chords.ts) | 音程、和弦类型、组成音/级数与按法生成 |
| [src/theory/chords.test.ts](../src/theory/chords.test.ts) | 和弦组成、音程与按法可弹性测试 |
| [src/theory/keys.ts](../src/theory/keys.ts) | 调内三/七和弦、可用音阶与罗马数字进行解析 |
| [src/theory/keys.test.ts](../src/theory/keys.test.ts) | 大/小调和弦与进行解析测试 |
| [src/theory/tab.ts](../src/theory/tab.ts) | 乐句时值、分小节、alphaTex 与纯文本 Tab 生成 |
| [src/theory/tab.test.ts](../src/theory/tab.test.ts) | 时值、分小节与 Tab 输出测试 |
| [src/content/index.ts](../src/content/index.ts) | 风格/进行/乐句 JSON 的类型与严格校验 |
| [src/content/content.test.ts](../src/content/content.test.ts) | 内容校验、原创来源与 zh/en 键一致测试 |
| [src/content/styles.json](../src/content/styles.json) | 五种风格的推荐音阶 |
| [src/content/progressions.json](../src/content/progressions.json) | 6 条常见和弦进行（罗马数字） |
| [src/content/phrases.json](../src/content/phrases.json) | 6 条原创风格示例乐句 |
| [src/audio/schedule.ts](../src/audio/schedule.ts) | 进行/和弦/音程/乐句的纯播放计划 |
| [src/audio/schedule.test.ts](../src/audio/schedule.test.ts) | 播放计划时间与音高测试 |
| [src/audio/synth.ts](../src/audio/synth.ts) | 用户手势启动的 Web Audio 合成器（共享单例） |
| [src/practice/session.ts](../src/practice/session.ts) | 找音首次作答计数与非重复下一题 |
| [src/practice/session.test.ts](../src/practice/session.test.ts) | 找音判分与换题测试 |
| [src/practice/random.ts](../src/practice/random.ts) | 校验过的可注入随机选择工具 |
| [src/practice/scaleQuiz.ts](../src/practice/scaleQuiz.ts) | 把位内音阶找音测验与判分 |
| [src/practice/scaleQuiz.test.ts](../src/practice/scaleQuiz.test.ts) | 音阶测验判分测试 |
| [src/practice/chordQuiz.ts](../src/practice/chordQuiz.ts) | 和弦名↔组成音测验 |
| [src/practice/chordQuiz.test.ts](../src/practice/chordQuiz.test.ts) | 和弦测验判分测试 |
| [src/practice/ear.ts](../src/practice/ear.ts) | 练耳音程/和弦性质/进行出题与计分 |
| [src/practice/ear.test.ts](../src/practice/ear.test.ts) | 练耳出题与计分测试 |
| [src/i18n/index.ts](../src/i18n/index.ts) | zh/en i18next 初始化（合并 modules 资源） |
| [src/i18n/zh.json](../src/i18n/zh.json) | 中文基础界面资源 |
| [src/i18n/en.json](../src/i18n/en.json) | 英文基础界面资源 |
| [src/i18n/zh.modules.json](../src/i18n/zh.modules.json) | 中文模块资源（导航、音阶、和弦、调、练耳、乐句） |
| [src/i18n/en.modules.json](../src/i18n/en.modules.json) | 英文模块资源 |
| [src/ui/App.tsx](../src/ui/App.tsx) | 应用外壳：语言、导航、找音页与离线更新反馈 |
| [src/ui/Nav.tsx](../src/ui/Nav.tsx) | hash 路由模块导航 |
| [src/ui/ModuleView.tsx](../src/ui/ModuleView.tsx) | 按路由选择模块页面 |
| [src/ui/Fretboard.tsx](../src/ui/Fretboard.tsx) | 带非颜色符号标记的通用指板图 |
| [src/ui/ScalesView.tsx](../src/ui/ScalesView.tsx) | 音阶与指型页与测验 |
| [src/ui/ChordsView.tsx](../src/ui/ChordsView.tsx) | 音程/和弦构建页与测验 |
| [src/ui/KeysView.tsx](../src/ui/KeysView.tsx) | 调内和弦与进行播放页 |
| [src/ui/EarView.tsx](../src/ui/EarView.tsx) | 练耳页 |
| [src/ui/PhrasesView.tsx](../src/ui/PhrasesView.tsx) | 原创乐句页（Tab、播放、降级文本 Tab） |
| [src/ui/AlphaTabScore.tsx](../src/ui/AlphaTabScore.tsx) | 懒加载 alphaTab 仅显示六线谱 |
| [src/ui/usePlayback.ts](../src/ui/usePlayback.ts) | 播放状态与当前小节/音高亮 hook |
| [src/ui/styles.css](../src/ui/styles.css) | 外壳与找音页移动优先样式 |
| [src/ui/modules.css](../src/ui/modules.css) | 导航、指板图与各模块样式 |
| [tests/practice.spec.ts](../tests/practice.spec.ts) | 找音键盘/语言/正误、布局与离线流程 |
| [tests/modules.spec.ts](../tests/modules.spec.ts) | 五个理论模块的关键流程与无横向溢出 |
| [public/icon-192.png](../public/icon-192.png) | 原创 192 px PWA 图标 |
| [public/icon-512.png](../public/icon-512.png) | 原创 512 px PWA/maskable 图标 |
| [public/apple-touch-icon.png](../public/apple-touch-icon.png) | 原创 180 px Apple 主屏幕图标 |

计划中的目录（storage、scripts 等）见 [AGENTS](../AGENTS.md)；不要把规划目录列成现有文件。
