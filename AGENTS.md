# AI 协作入口 / Agent Guide

## 一句话目标 / Goal

构建一个移动练习优先、桌面可扩展的电吉他 PWA，把理论、指板、真实弹奏反馈、原创风格应用及少量音频工具串成练习闭环。

本文件适用于所有 AI 编码工具，包括 GitHub Copilot、MiniMax Code 和读取 CLAUDE.md 的工具。**当前 Phase 1 已实现：** 指板找音（默认“听弹奏”：麦克风调音器 + pitchy 单音识别，点击作答备用）、节拍器/跟拍/题型范围/本地统计，以及音阶与指型、和弦构建、调内和弦与进行、练耳（App 合成播放）、原创风格乐句（alphaTab 六线谱；第一/第二部分分阶段课程，含 Pop）、和弦转换与和弦音练习（`#/harmony`）；Phase 1 的 FILE_INDEX 生成/CI 检查已完成。Phase 3 最小 Studio（`#/studio`：本机输入电平、Amp/Drive 旁通、录音/回放/WAV 导出、Looper 叠录）已实现并部署；指板页「听我练」（Phase 2 最小版）与统一 UI 工作台（分组导航、深色主题）也已部署。Jam 伴奏（`#/jam`，合成伴奏、预设/自建进行、参考乐曲卡、干声录音）与录音室设备检查已部署。已部署（1365eb5）：Amp 效果链（EQ/压缩/过载失真/延迟/混响，5 个预设，见 ADR-0006）与和声练习 `#/harmony`。已部署（c2f2885）：全局输入栏/总音量/Amp 预设/调音提示保留与 `#/songs` 用户导入分轨（见 ADR-0003/0004），以及 3 首按需下载的内置 CC 分轨练习曲（`public/stems/`，见 ADR-0005）。本分支 `yizu-degi-phase-one-fretboard` 由 Pages 部署。和弦/节奏识别、NAM 音色与完整混音需后续明确任务，不因自动执行模式扩大范围。

## 先读顺序 / Read First

0. [AI_START_HERE.md](AI_START_HERE.md)：给新 AI 的单文件接手摘要（状态、命令、架构、约束、下一步），可直接发给 Claude/MiniMax Code/Codex；与本文件冲突时以本文件和代码为准。
1. [AGENTS.md](AGENTS.md)：本文件，协作边界与约定。
2. [docs/HANDOFF.md](docs/HANDOFF.md)：最新进度、阻塞与交接。
3. [docs/ROADMAP.md](docs/ROADMAP.md)：本次工作的阶段、范围和验收。
4. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：分层、接口边界和音频路线。
5. 相关 ADR：[Web 优先](docs/decisions/ADR-0001-web-first.md)、[技术栈](docs/decisions/ADR-0002-tech-stack.md)。

涉及教学内容时再读 [CONTENT GUIDE](docs/CONTENT_GUIDE.md)，涉及音频/依赖时再读 [RESEARCH](docs/RESEARCH.md)；通过 [FILE INDEX](docs/FILE_INDEX.md) 找文件。已有决定与新任务冲突时，应记录问题并取得确认，不静默换栈或扩大范围。

## 已选技术栈 / Selected Stack

React、TypeScript、Vite、vite-plugin-pwa、i18next、pitchy、Dexie、tonal（理论层）、@coderline/alphatab（仅 UI 懒加载显示六线谱）、Vitest 与 Playwright 已核实版本并锁定在 package-lock.json。其余库仍为计划，按使用需求引入，不预装未用库。

| 职责 | 选择 |
|---|---|
| UI / 类型 / 构建 | React + TypeScript（strict）+ Vite |
| 安装与离线体验 | `vite-plugin-pwa`，iPhone Safari 添加到主屏幕 |
| 静态托管 | GitHub Pages |
| 音乐理论 | `tonal`，包在纯理论层内使用 |
| 五线谱 / Tab | `alphaTab`，内容与渲染适配器分离 |
| 音频 | Web Audio + AudioWorklet；确有需要时再引入 Tone.js |
| 单音识别 | `pitchy`（McLeod）；YIN 是研究中的算法备选 |
| 和弦识别基础 | `@spotify/basic-pitch`；音符转录后还需和弦推断 |
| 本地存储 | IndexedDB + Dexie |
| 国际化 | `i18next`，`zh` / `en` |
| 测试 | Vitest + Playwright |

NAM / `nam-web` 是后续音色方向，不是 Phase 1 的必装依赖。Basic Pitch 的实时性、设备算力和准确率必须实测，不把转录模型视作开箱即用的和弦判分器。

## 目录约定 / Planned Layout

下面是整体规划；当前已有 src/theory、src/content、src/audio、src/practice、src/storage、src/ui、src/i18n、tests、public、scripts、.github 与 docs，实际文件见 FILE_INDEX，不创建空占位目录：

```text
src\
  content\        JSON 教学内容、原创乐句与元数据
  theory\         音程、音阶、和弦、调内关系的纯函数
  audio\          输入、识别、效果、节拍器与录音适配
  practice\       练习会话、判分、进度与统计
  ui\             页面与复用组件
  i18n\           zh/en 资源与语言配置
  storage\        Dexie 数据访问与版本迁移
tests\            跨模块与端到端测试
public\           经授权的静态资源、PWA 图标等
scripts\          FILE_INDEX 生成与检查（docs:index / docs:check）
docs\             当前已有的设计、研究与交接文档
```

不要提前创建空目录或占位实现。源码细分目录在实际开发时按需要建立；理论层不可依赖 React、DOM、音频设备或数据库。

## 真实命令 / Commands

使用 Node 24.x / npm 11.x（已验证 24.24.0 / 11.21.3）；提交 lockfile，换设备优先 `npm ci`。开发/预览路径为 `/GT_trainer/`。

| 目的 | 当前命令 |
|---|---|
| 首次安装 | `npm install` |
| 按已提交的 lockfile 复现 | `npm ci` |
| 本地开发 | `npm run dev` |
| 单元测试（非 watch） | `npm run test` |
| 端到端测试 | `npm run test:e2e` |
| 类型检查与生产构建 | `npm run build` |
| 本地预览构建 | `npm run preview` |
| 安装 E2E 浏览器 | `npx playwright install chromium` |
| 重新生成文件索引表 | `npm run docs:index`（然后补写新文件的 TODO 说明） |
| 检查文件索引同步（CI 同款） | `npm run docs:check` |

`test:e2e` 要先运行 `build`，并保持 4173 端口空闲（若被其他预览占用，可临时复制 playwright.config.ts 改端口后用 `npx playwright test -c <副本>`，副本不要提交，并加入 `.git/info/exclude`，否则 docs:check 会把它算作新文件）。空 hash 打开今日首页（`src/ui/TodayView.tsx`），各模块通过 URL hash 访问：`#/fretboard`、`#/scales`、`#/chords`、`#/keys`、`#/harmony`、`#/ear`、`#/phrases`、`#/studio`、`#/jam`、`#/songs`（`#/jam` 可带 `?phrase=<id>`）；理论模块（含 `#/harmony` 练习）文案放 `src/i18n/*.modules.json`，练习工具文案放 `src/i18n/practice.*.json`，Studio 文案放 `src/i18n/studio.*.json`，Jam 文案放 `src/i18n/jam.*.json`，全局音频栏/Amp 文案放 `src/i18n/audio.*.json`，分轨页文案放 `src/i18n/songs.*.json`，zh/en 键必须一致；各组顶层键不得重名（浅合并）。`.github/workflows/ci.yml` 在每次推送/PR 运行 docs:check、单测与构建；部署仍只由 pages.yml 负责。真实 iPhone Safari、Intel Mac 与声卡测试仍待进行，不用自动化模拟替代。

## 编码与内容约定 / Conventions

- TypeScript 开启 strict；使用明确类型和边界验证，不以 `any` 或静默默认值掩盖无效数据。
- 理论引擎用可测试的纯函数；内容用 JSON；理论、内容、UI 相互解耦，为未来原生端复用语义与数据保留边界。
- 所有用户可见 UI 文案走 i18n，不在组件硬编码中文/英文；内容中的说明使用翻译键。音名、和弦符号与级数按领域规则显示，不简单当作普通文案翻译。
- **识别只接收干声**：在音箱模拟、过载、混响等效果之前分支；不要用湿声评分。
- AudioWorklet 保持实时处理路径轻量；模型推理与 UI 更新不得阻塞音频回调。Worker/推理后端的可行性通过 spike 决定，不臆定实现。
- 识别结果携带时间、置信度与状态；无输入、低置信度、拒绝授权和设备断开应明确显示，不伪装成答错或成功。
- 麦克风/声卡输入由用户主动开启；默认不把录音上传服务器。监听默认关闭，避免扬声器回授；提供明显的启停和音量控制。
- 测试覆盖理论关系、内容校验、练习判分与关键用户流程。音频性能记录真实设备、浏览器、样本和测量方法，不用桌面自动化结果替代 iPhone 实测。
- 尊重已有改动；只修改本次任务相关文件。依赖和模型的许可证应分别核实并保留要求的 notices。

## 每次工作结束 / Required Handoff

**每次工作结束必须更新 [docs/HANDOFF.md](docs/HANDOFF.md) 和 [docs/FILE_INDEX.md](docs/FILE_INDEX.md)。** 没有新增文件时，也要确认索引仍准确；Phase 1 的自动生成不能代替交接说明。

HANDOFF 记录：做了什么、未做什么、可复现的检查及结果、尚未解决的问题、下一步，以及当前 Git/推送状态。未运行的检查写“未运行”，待核实的事实写“待核实/TODO”。不要把本地完成等同于已经推送或部署。

涉及架构决定时更新相关 ADR；涉及命令/目录时同步本文件。提交和推送只在用户明确要求时执行，不因本交接规则自动提交。个人公开仓库不要使用公司作者邮箱。

## 禁止事项 / Do Not

- 不提交密钥、Token、密码、私钥、含凭据的 URL 或本地录音/个人练习数据。
- 不内置受版权保护的歌曲谱、录音、伴奏或 Guitar Playback 课程内容；不能因为网上可下载就重新分发。唯一例外是协议允许转载的 CC 分轨（BY/BY-SA/BY-NC/BY-NC-SA，不含 ND），须带完整署名、改动说明与协议链接（ADR-0005，`builtinStems.ts` 校验）。
- 不抓取、复制或改写付费课程充当项目内容。可以使用原创“某风格”乐句/进行，引用歌曲名及和弦进行事实并链接原课程/视频。
- 用户本地导入 Guitar Pro / MusicXML 是未来能力，不代表允许把导入文件上传、分享或提交仓库。
- 代码许可证不覆盖音箱模型、soundfont、谱例、采样、字体等资源；TONE3000 模型免费也不自动允许内置分发。
- 不擅自添加 LICENSE；项目许可仍由用户决定。无 LICENSE 不代表公共领域。
