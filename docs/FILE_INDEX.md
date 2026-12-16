# 文件索引 / File Index

更新：2026-12-15（和声实时判分、本机备份、分轨变速）。文件表由 `npm run docs:index` 按 `git ls-files`（含未忽略的新文件）重新生成：保留已有说明，新文件追加并标 TODO，需手工补一句话说明；`npm run docs:check`（CI 中运行）在文件集合、文件数不一致或仍有 TODO 时失败。目录表与本段仍手工维护；每次工作结束与 HANDOFF 同步更新。

范围：全部 Git 跟踪文件；不列 `.git`、编辑器本地状态、被忽略的 node_modules/dist/测试输出或本机临时测试配置（本机排除的 `pw.alt.config.ts` 不会被脚本列入）。当前共 **227 个文件**；无 LICENSE。截图仅保存在会话目录，不列作仓库文件。

## 当前目录 / Current Directories

| 目录 | 一句话说明 |
|---|---|
| [仓库根目录](../) | 项目入口、跨 AI 规则与构建/测试配置 |
| [docs](./) | 愿景、研究、设计、内容规范、路线与交接文档 |
| [docs/decisions](decisions/) | 已确认选型的 ADR |
| [src](../src/) | React 应用入口与各模块 |
| [src/theory](../src/theory/) | 无 DOM 的音高、音阶、和弦、调与 Tab 纯函数 |
| [src/content](../src/content/) | 原创教学 JSON 与加载时校验器 |
| [src/audio](../src/audio/) | 输出：播放计划、合成器、节拍器；输入：麦克风、pitchy 识别与稳定判定；Studio 录音/效果/循环引擎 |
| [src/practice](../src/practice/) | 各测验的出题、判分与可注入随机数 |
| [src/storage](../src/storage/) | Dexie/IndexedDB 本地练习记录 |
| [src/ui](../src/ui/) | 导航、各模块页面、指板组件与样式 |
| [src/i18n](../src/i18n/) | i18next 配置与 zh/en 资源 |
| [tests](../tests/) | 生产预览上的移动/桌面 Chromium E2E（含伪造麦克风流） |
| [public](../public/) | 原创 PWA 与 Apple 主屏幕图标、第三方许可说明 |
| [scripts](../scripts/) | FILE_INDEX 生成与同步检查脚本 |
| [.github/workflows](../.github/workflows/) | CI 检查与 GitHub Pages 部署 |

## 当前文件 / Current Files

| 文件 | 一句话说明 |
|---|---|
| [README.md](../README.md) | 项目简介、当前模块状态、命令与文档导航 |
| [AGENTS.md](../AGENTS.md) | 所有 AI 工具的阅读顺序、阶段边界、命令与协作约定 |
| [CLAUDE.md](../CLAUDE.md) | 单行指向 AGENTS 的兼容入口 |
| [.gitignore](../.gitignore) | Node/Vite、系统、编辑器和敏感/本地数据忽略规则 |
| [.github/workflows/pages.yml](../.github/workflows/pages.yml) | 仅 main 推送或在 main 手动触发时测试、构建并部署 GitHub Pages |
| [docs/VISION.md](VISION.md) | 产品定位、竞品差距假设与功能愿景 |
| [docs/RESEARCH.md](RESEARCH.md) | 技术约束、外部参考、许可证与待核实项 |
| [docs/ARCHITECTURE.md](ARCHITECTURE.md) | 已实现分层、AudioContext 协调、PWA 缓存策略与后续信号链 |
| [docs/ROADMAP.md](ROADMAP.md) | Phase 0–4 范围、各模块状态与验收 |
| [docs/decisions/ADR-0001-web-first.md](decisions/ADR-0001-web-first.md) | Web 优先、后续可选原生音频壳的决定 |
| [docs/decisions/ADR-0002-tech-stack.md](decisions/ADR-0002-tech-stack.md) | 技术栈、已装版本、alphaTab（MPL-2.0）/Bravura（OFL）许可义务 |
| [docs/CONTENT_GUIDE.md](CONTENT_GUIDE.md) | 已实现内容 JSON 格式与校验、草案与版权规则 |
| [docs/FILE_INDEX.md](FILE_INDEX.md) | 本索引 |
| [docs/HANDOFF.md](HANDOFF.md) | 当前实现、验证结果、未验收项、合并风险与接力清单 |
| [package.json](../package.json) | Node/npm 范围、命令（含 docs:index/docs:check）与直接依赖（tonal、alphaTab、pitchy、Dexie 等） |
| [package-lock.json](../package-lock.json) | npm 可复现的精确依赖树 |
| [tsconfig.json](../tsconfig.json) | strict TypeScript 配置 |
| [vite.config.ts](../vite.config.ts) | React、Vitest（src 与 scripts 测试）、子路径与 PWA 预缓存（含 woff2、排除 alphaTab worker） |
| [playwright.config.ts](../playwright.config.ts) | 移动/桌面 Chromium 与 4173 生产预览测试配置 |
| [index.html](../index.html) | Web 入口、viewport、主题与 Apple 图标 |
| [src/main.tsx](../src/main.tsx) | React/i18n/CSS 初始化（practice.css 在 styles.css 之后） |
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
| [src/audio/pitch.ts](../src/audio/pitch.ts) | 频率/MIDI/音分换算、调音读数、电平与 pitchy 分析帧 |
| [src/audio/tracker.ts](../src/audio/tracker.ts) | 噪声门、clarity 阈值与稳定一段时间才判定的纯函数状态机 |
| [src/audio/pitch.test.ts](../src/audio/pitch.test.ts) | 合成正弦/谐波识别、调音偏差与稳定器测试 |
| [src/audio/microphone.ts](../src/audio/microphone.ts) | 手势内启动 AudioContext、干声约束、释放与错误分类 |
| [src/audio/microphone.test.ts](../src/audio/microphone.test.ts) | 麦克风错误分类测试 |
| [src/audio/metronome.ts](../src/audio/metronome.ts) | 节拍器 look-ahead 调度、拍号/重音、点按测速与拍点屏蔽纯函数 |
| [src/audio/metronome.test.ts](../src/audio/metronome.test.ts) | 调度、BPM 夹取、测速与屏蔽窗口测试 |
| [src/audio/onset.ts](../src/audio/onset.ts) | 拨弦起音检测（低通、能量比、持续检查排除节拍器点击）与起音记录 |
| [src/audio/chroma.ts](../src/audio/chroma.ts) | FFT 色度、平均与和弦模板余弦匹配 |
| [src/practice/playalong.ts](../src/practice/playalong.ts) | 听我练：音阶逐音序列与判定、节奏早/在/晚估算、扫弦和弦集合与判定状态机 |
| [src/practice/playalong.test.ts](../src/practice/playalong.test.ts) | 合成信号的音阶、起音、节奏与和弦（含 A7/D7/E7）测试 |
| [src/practice/session.ts](../src/practice/session.ts) | 出题（混合/任意/指定弦/六弦逐根，逐根须覆盖全部 6 弦否则拒绝）、练习范围、可选焦点音（薄弱音复练）、点击与听音判分、严格八度、跳过与历史 |
| [src/practice/session.test.ts](../src/practice/session.test.ts) | 正误判分、听音/八度/错弦、范围与逐弦覆盖测试 |
| [src/practice/random.ts](../src/practice/random.ts) | 校验过的可注入随机选择工具 |
| [src/practice/scaleQuiz.ts](../src/practice/scaleQuiz.ts) | 把位内音阶找音测验与判分 |
| [src/practice/scaleQuiz.test.ts](../src/practice/scaleQuiz.test.ts) | 音阶测验判分测试 |
| [src/practice/chordQuiz.ts](../src/practice/chordQuiz.ts) | 和弦名↔组成音测验 |
| [src/practice/chordQuiz.test.ts](../src/practice/chordQuiz.test.ts) | 和弦测验判分测试 |
| [src/practice/ear.ts](../src/practice/ear.ts) | 练耳音程/和弦性质/进行出题与计分 |
| [src/practice/ear.test.ts](../src/practice/ear.test.ts) | 练耳出题与计分测试 |
| [src/practice/drill.ts](../src/practice/drill.ts) | 跟拍练习：每 N 拍出题、M 拍内作答、超时与反应时间 |
| [src/practice/drill.test.ts](../src/practice/drill.test.ts) | 跟拍窗口与统计汇总测试 |
| [src/practice/stats.ts](../src/practice/stats.ts) | 正确率、平均反应时间、最慢/最常错音汇总纯函数 |
| [src/storage/db.ts](../src/storage/db.ts) | Dexie 数据库（v2 兼容升级保留 v1 attempts）：练习记录、短练完成日志、本机录音库（元数据与音频分表、单条读取）、存储错误分类/事件；清除统计不删录音 |
| [src/i18n/index.ts](../src/i18n/index.ts) | zh/en i18next 初始化，合并模块与练习工具资源 |
| [src/i18n/zh.json](../src/i18n/zh.json) | 中文基础界面资源 |
| [src/i18n/en.json](../src/i18n/en.json) | 英文基础界面资源 |
| [src/i18n/zh.modules.json](../src/i18n/zh.modules.json) | 中文模块资源（导航、音阶、和弦、调、练耳、乐句） |
| [src/i18n/en.modules.json](../src/i18n/en.modules.json) | 英文模块资源 |
| [src/i18n/practice.zh.json](../src/i18n/practice.zh.json) | 节拍器/跟拍/设置/统计的中文资源 |
| [src/i18n/practice.en.json](../src/i18n/practice.en.json) | 节拍器/跟拍/设置/统计的英文资源 |
| [src/ui/App.tsx](../src/ui/App.tsx) | 应用外壳：语言、模块导航、今日短练状态/保存、偏好持久化与存储失败提示；指板页的监听/点击模式、调音→练习、反馈与离线更新；离开指板页释放麦克风并停止节拍器 |
| [src/ui/Nav.tsx](../src/ui/Nav.tsx) | hash 路由模块导航：空 hash 为今日，`#/fretboard` 指板；录音室有未保存音频时应用内切换与浏览器后退/前进先确认，取消则恢复 `#/studio` |
| [src/ui/ModuleView.tsx](../src/ui/ModuleView.tsx) | 按路由选择模块页面 |
| [src/ui/Fretboard.tsx](../src/ui/Fretboard.tsx) | 带非颜色符号标记的通用指板图 |
| [src/ui/ScalesView.tsx](../src/ui/ScalesView.tsx) | 音阶与指型页与测验 |
| [src/ui/ChordsView.tsx](../src/ui/ChordsView.tsx) | 音程/和弦构建页与测验 |
| [src/ui/KeysView.tsx](../src/ui/KeysView.tsx) | 调内和弦与进行播放页 |
| [src/ui/EarView.tsx](../src/ui/EarView.tsx) | 练耳页 |
| [src/ui/PhrasesView.tsx](../src/ui/PhrasesView.tsx) | 原创乐句页（Tab、播放、降级文本 Tab） |
| [src/ui/AlphaTabScore.tsx](../src/ui/AlphaTabScore.tsx) | 懒加载 alphaTab 仅显示六线谱 |
| [src/ui/usePlayback.ts](../src/ui/usePlayback.ts) | 模块播放状态与当前小节/音高亮；切后台或卸载时停止 |
| [src/ui/styles.css](../src/ui/styles.css) | 外壳与找音页移动优先样式 |
| [src/ui/modules.css](../src/ui/modules.css) | 导航、指板图与各模块样式 |
| [src/ui/useMetronome.ts](../src/ui/useMetronome.ts) | 节拍器 Hook：AudioContext 预排程、视觉拍点、切后台停止 |
| [src/ui/useDrill.ts](../src/ui/useDrill.ts) | 跟拍练习 Hook：按拍出题、超时与记录 |
| [src/ui/MetronomePanel.tsx](../src/ui/MetronomePanel.tsx) | 节拍器面板：大拍点、BPM、测速、拍号、重音与音量 |
| [src/ui/PracticeSettings.tsx](../src/ui/PracticeSettings.tsx) | 题型、弦、品位、音范围与跟拍设置 |
| [src/ui/StatsPanel.tsx](../src/ui/StatsPanel.tsx) | 本地练习统计页 |
| [src/ui/practice.css](../src/ui/practice.css) | 新工具样式、反馈动画、减少动效与深色模式（须在 styles.css 之后导入） |
| [src/ui/useMicrophone.ts](../src/ui/useMicrophone.ts) | 麦克风生命周期 Hook：分析循环、电平、切后台释放；停止/卸载会作废尚未返回的权限请求 |
| [src/ui/MicPanel.tsx](../src/ui/MicPanel.tsx) | 麦克风开关、输入电平与状态/错误提示 |
| [src/ui/TunerPanel.tsx](../src/ui/TunerPanel.tsx) | 标准调弦调音器：音名、最近空弦、音分指针与已调准标记 |
| [src/ui/PlayAlongPanel.tsx](../src/ui/PlayAlongPanel.tsx) | 听我练页：音阶逐音反馈、节奏估算、扫弦和弦作答与限制说明 |
| [src/ui/playalong.css](../src/ui/playalong.css) | 听我练页样式 |
| [tests/playalong.spec.ts](../tests/playalong.spec.ts) | 伪造麦克风流：音阶对/错/不判、节奏早晚、和弦对/错/不判、拒权与释放 |
| [tests/practice.spec.ts](../tests/practice.spec.ts) | 点击模式：键盘/语言/正误、布局及 manifest/缓存离线流程 |
| [tests/modules.spec.ts](../tests/modules.spec.ts) | 五个理论模块的关键流程与无横向溢出 |
| [tests/listening.spec.ts](../tests/listening.spec.ts) | 伪造麦克风流：调音器、听音判分/自动下一题、噪声/后台/断开/拒绝权限 |
| [tests/tools.spec.ts](../tests/tools.spec.ts) | 节拍器、跟拍超时/反应时间、六弦逐根、范围与统计持久化流程 |
| [public/icon-192.png](../public/icon-192.png) | 原创 192 px PWA 图标 |
| [public/icon-512.png](../public/icon-512.png) | 原创 512 px PWA/maskable 图标 |
| [public/apple-touch-icon.png](../public/apple-touch-icon.png) | 原创 180 px Apple 主屏幕图标 |
| [public/third-party-notices.txt](../public/third-party-notices.txt) | 构建中第三方组件许可说明：alphaTab MPL-2.0、Bravura OFL 1.1、Dexie Apache-2.0 全文，fflate/React/scheduler/i18next/react-i18next/html-parse-stringify/pitchy/fft.js/Tonal 的 MIT 声明；页脚链接 |
| [.github/workflows/ci.yml](../.github/workflows/ci.yml) | 推送/PR：索引、单测、构建、双 Chromium E2E 与失败 trace（不部署） |
| [scripts/file-index.mjs](../scripts/file-index.mjs) | `docs:index` 重新生成本表与文件数（保留说明、新文件标 TODO）；`docs:check` 不同步或缺说明时失败 |
| [scripts/file-index.test.ts](../scripts/file-index.test.ts) | 索引生成/检查纯函数测试 |
| [src/audio/studio.ts](../src/audio/studio.ts) | Studio 音频引擎：输入/声道选择、电平、Amp/Drive 与旁通、监听、AudioWorklet 采集、回放与延迟估计 |
| [src/audio/studioDsp.test.ts](../src/audio/studioDsp.test.ts) | 电平、增益、失真曲线、WAV 编码与循环叠录对齐测试 |
| [src/audio/studioDsp.ts](../src/audio/studioDsp.ts) | Studio 纯函数：电平/dB、Drive/Tone 映射、WAV 编码、循环相位、叠录与混音 |
| [src/i18n/studio.en.json](../src/i18n/studio.en.json) | Studio 英文资源 |
| [src/i18n/studio.zh.json](../src/i18n/studio.zh.json) | Studio 中文资源 |
| [src/ui/StudioView.tsx](../src/ui/StudioView.tsx) | Studio 页（`#/studio`）：输入、电平、Amp、监听、录音/导出与 Looper、保存状态/替换确认与本机录音库 |
| [src/ui/studio.css](../src/ui/studio.css) | Studio 滑块、电平表与警示样式 |
| [src/ui/useStudio.ts](../src/ui/useStudio.ts) | Studio 状态 Hook：录音（完成后自动存库）、循环/叠录/撤销与混音快照保存、库内回放、音量；切后台/离页释放设备并停止声音 |
| [tests/studio.spec.ts](../tests/studio.spec.ts) | 伪造输入流：非空录音、回放、WAV 导出、Amp 旁通差异、循环叠录、离页确认与释放、录音库保存→切模块→刷新→播放/改名/导出/删除、写入失败不报已保存与重试 |
| [tests/integration.spec.ts](../tests/integration.spec.ts) | 跨模块：调音 → 听我练音阶 → Studio 录音/循环 → 返回练习；检查音轨释放、Studio 音频上下文关闭、统计保留与页脚说明随模块切换 |
| [src/ui/Icon.tsx](../src/ui/Icon.tsx) | 轻量描边 SVG 图标（导航、品牌、播放、锁、耳机、警示等），aria-hidden，颜色继承 currentColor |
| [src/practice/goals.test.ts](../src/practice/goals.test.ts) | 短练目标单测：计数/完成、音阶完成、薄弱音（排除和弦/音阶）与今日汇总 |
| [src/practice/goals.ts](../src/practice/goals.ts) | 今日短练纯逻辑：目标（指板 10/薄弱音 10/音阶 1/练耳 5）、结果、完成记录与薄弱音/今日进度计算 |
| [src/storage/prefs.test.ts](../src/storage/prefs.test.ts) | 偏好解析/降级与存储错误分类单测 |
| [src/storage/prefs.ts](../src/storage/prefs.ts) | localStorage 非敏感偏好（语言、指板模式/题型/范围/严格八度）逐项校验；不保存麦克风/监听状态 |
| [src/ui/GoalBar.tsx](../src/ui/GoalBar.tsx) | 短练进度条与完成结果（分数、平均反应、错音、保存状态、回到今日/再练/重试） |
| [src/ui/RecordingLibrary.tsx](../src/ui/RecordingLibrary.tsx) | 本机录音库列表：真实波形、逐条加载播放、导出 WAV、改名、确认删除与错误重试 |
| [src/ui/TodayView.tsx](../src/ui/TodayView.tsx) | 今日首页（空 hash）：主短练入口/继续、薄弱音复练、音阶与练耳短练、快捷入口、最近完成 |
| [src/ui/studioGuard.ts](../src/ui/studioGuard.ts) | 录音室未保存音频的离开确认标记（应用内切换与浏览器后退/前进确认；关页/刷新无法阻止） |
| [src/ui/today.css](../src/ui/today.css) | 今日首页、短练进度条、焦点徽标与存储提示横幅样式 |
| [tests/today.spec.ts](../tests/today.spec.ts) | E2E：今日入口与旧深链接、10 题短练完成只记一次、偏好跨刷新、Dexie v1 数据升级与薄弱音复练 |
| [docs/HARDWARE_TEST_PRESONUS.md](HARDWARE_TEST_PRESONUS.md) | PreSonus 声卡在 Intel MacBook/iPhone 上的真机检查步骤与结果记录模板（未填写即未验证） |
| [src/audio/deviceCheck.test.ts](../src/audio/deviceCheck.test.ts) | 单侧声道检测、界面设备名脱敏、诊断文本（不含任何设备名/ID）与语音处理检查的单测 |
| [src/audio/deviceCheck.ts](../src/audio/deviceCheck.ts) | 设备检查纯逻辑：左右声道单侧信号判断、界面设备名脱敏、不含设备名/ID 的诊断文本、未关闭的语音处理项 |
| [src/audio/jamPattern.test.ts](../src/audio/jamPattern.test.ts) | 各 groove 鼓/贝斯/comping 事件与 voicing 的单测 |
| [src/audio/jamPattern.ts](../src/audio/jamPattern.ts) | Jam 节奏型纯函数：按 groove/comping/voicing 生成每小节鼓、贝斯、和弦事件 |
| [src/audio/jamPlayer.test.ts](../src/audio/jamPlayer.test.ts) | 伴奏播放器调度单测（假 AudioContext 与定时器，重复开始不叠音、停止清理、先 start 后 stop） |
| [src/audio/jamPlayer.ts](../src/audio/jamPlayer.ts) | Jam 伴奏合成播放器：前瞻调度鼓/贝斯/和弦到 StudioEngine 的 backingGain，可注入时钟，stop 静音并清理 |
| [src/content/jam.json](../src/content/jam.json) | 7 个原创 Jam 预设（调、级数进行、groove、comping、速度、推荐音阶），带 provenance |
| [src/content/jam.test.ts](../src/content/jam.test.ts) | Jam 内容校验：预设引用的进行/音阶存在、参考曲 https 主机白名单、无空字段、中英键齐全 |
| [src/content/jam.ts](../src/content/jam.ts) | Jam 预设与参考乐曲内容的类型、加载与校验 |
| [src/content/jamSongs.json](../src/content/jamSongs.json) | 22 首参考乐曲元数据（风格、通用和声描述、对应预设、来源 URL 与搜索链接），无谱/歌词/录音 |
| [src/i18n/jam.en.json](../src/i18n/jam.en.json) | Jam 页、预设与参考乐曲卡的英文文案 |
| [src/i18n/jam.zh.json](../src/i18n/jam.zh.json) | Jam 页、预设与参考乐曲卡的中文文案 |
| [src/storage/jamLibrary.test.ts](../src/storage/jamLibrary.test.ts) | 自建进行本机存储的解析校验、上限与名称清理单测 |
| [src/storage/jamLibrary.ts](../src/storage/jamLibrary.ts) | 自建 Jam 进行的 localStorage 存储（gt-trainer.jam.v1，逐项校验、上限 50） |
| [src/theory/jam.test.ts](../src/theory/jam.test.ts) | 调内级数→和弦符号、移位、大小调切换与小节计时的单测 |
| [src/theory/jam.ts](../src/theory/jam.ts) | Jam 理论纯函数：调内级数解析为和弦符号与和弦音、移位、大小调切换、小节时长 |
| [src/ui/DeviceCheck.tsx](../src/ui/DeviceCheck.tsx) | 录音室设备检查面板：设备信息、延迟估计、语音处理、左右声道电平与单侧提示、复制诊断信息 |
| [src/ui/JamView.tsx](../src/ui/JamView.tsx) | Jam 伴奏页（#/jam）：预设、自建进行、混音与 comping、当前和弦/音阶指板、乐句跳转、干声录音、参考乐曲卡 |
| [src/ui/jam.css](../src/ui/jam.css) | Jam 页样式（小节条、当前和弦、预设与参考曲卡片、响应式） |
| [tests/jam.spec.ts](../tests/jam.spec.ts) | Jam E2E：不自动发声、换预设不叠音、离页关闭音频、乐句往返、自建进行持久化、外链属性、设备检查、伴奏下录干声 |
| [src/content/songRecommend.test.ts](../src/content/songRecommend.test.ts) | 参考曲推荐测试：按当前和弦排序、移调/循环起点/骨架档位、未知调与灵感分组 |
| [src/content/songRecommend.ts](../src/content/songRecommend.ts) | 参考曲推荐：用当前 Jam 实际和弦对每首曲的已核实曲段和声打分分档，另列仅调式/风格的灵感 |
| [src/storage/phraseProgress.test.ts](../src/storage/phraseProgress.test.ts) | 乐句课程进度解析/序列化测试：版本、未知 id 与损坏数据 |
| [src/storage/phraseProgress.ts](../src/storage/phraseProgress.ts) | 乐句课程进度（当前课/步骤、自报已练过）localStorage 读写与校验；非评分 |
| [src/theory/progressionMatch.test.ts](../src/theory/progressionMatch.test.ts) | 进行匹配纯函数测试：同型、移调、循环起点、延长小节、三/七和弦骨架与片段 |
| [src/theory/progressionMatch.ts](../src/theory/progressionMatch.ts) | 和弦进行匹配纯函数：保留级数顺序与和弦性质，分出同型/循环/延长/骨架/片段档位 |
| [src/ui/SongRecommendations.tsx](../src/ui/SongRecommendations.tsx) | Jam 参考曲区：当前进行摘要、匹配卡（理由/曲段/移调说明）、灵感、空状态与显式“浏览全部” |
| [src/ui/phrases.css](../src/ui/phrases.css) | 乐句页第一/第二部分切换、课程三步（听/慢练/应用）与进度样式 |
| [docs/decisions/ADR-0003-global-audio-io.md](decisions/ADR-0003-global-audio-io.md) | 全局输入/总音量/Amp 预设/调音提示保留的决策与 iOS 限制 |
| [docs/decisions/ADR-0004-user-imported-stems.md](decisions/ADR-0004-user-imported-stems.md) | 用户导入分轨：只用用户音频、不做浏览器 AI 分轨、内存策略、变速推迟 |
| [src/audio/amp.ts](../src/audio/amp.ts) | 录音室和全局监听共用门、压缩、踏板、Amp、EQ、箱体、延迟与混响 |
| [src/audio/ampPresets.test.ts](../src/audio/ampPresets.test.ts) | Amp 预设微调/已修改/恢复/自定义上限单测 |
| [src/audio/ampPresets.ts](../src/audio/ampPresets.ts) | 5 个原创 Amp 预设与自定义预设纯函数 |
| [src/audio/output.ts](../src/audio/output.ts) | 每个 AudioContext 的总音量 master 节点（持久、可静音、实时更新） |
| [src/audio/stemPlayer.ts](../src/audio/stemPlayer.ts) | 同步原速/保调慢放、A–B、预备拍、和弦谱鼓组与预算保护 |
| [src/audio/stems.test.ts](../src/audio/stems.test.ts) | 分轨归类、增益、A–B、小节/鼓组对齐、tap tempo、内存预算单测 |
| [src/audio/stems.ts](../src/audio/stems.ts) | 分轨纯函数：文件过滤与归类、静音/独奏增益、循环、小节时间、鼓组事件、内存估算 |
| [src/content/stemSources.json](../src/content/stemSources.json) | 公开分轨来源清单（原站链接、作者、协议、来源页 BPM/调；不转存） |
| [src/content/stemSources.test.ts](../src/content/stemSources.test.ts) | 来源清单校验（https、字段齐全）与文件名集合完全一致才匹配的单测（部分重合不匹配） |
| [src/content/stemSources.ts](../src/content/stemSources.ts) | 来源清单类型、校验与导入文件名集合完全一致时的建议匹配（仅提示，由用户确认署名） |
| [src/i18n/audio.en.json](../src/i18n/audio.en.json) | 英文：全局音频栏与 Amp 文案 |
| [src/i18n/audio.zh.json](../src/i18n/audio.zh.json) | 中文：全局音频栏与 Amp 文案 |
| [src/i18n/songs.en.json](../src/i18n/songs.en.json) | 英文：我的分轨页与来源清单文案 |
| [src/i18n/songs.zh.json](../src/i18n/songs.zh.json) | 中文：我的分轨页与来源清单文案 |
| [src/practice/tunerHold.test.ts](../src/practice/tunerHold.test.ts) | 调音提示保留时长（fake timers）单测 |
| [src/practice/tunerHold.ts](../src/practice/tunerHold.ts) | 调音提示：实时/弱化保留 4 秒/清空的状态机 |
| [src/storage/audioSettings.ts](../src/storage/audioSettings.ts) | localStorage 音频设置（设备、总音量、Amp、预设）读写与校验 |
| [src/ui/AmpControls.tsx](../src/ui/AmpControls.tsx) | Amp 开关、旋钮、预设选择/已修改/恢复/保存自定义 |
| [src/ui/AudioBar.tsx](../src/ui/AudioBar.tsx) | 全局音频栏：总音量/静音、输入开关与电平/削波、设备、回退提示、监听与 Amp |
| [src/ui/SongsView.tsx](../src/ui/SongsView.tsx) | 我的分轨页（#/songs）：导入、混音、播放、和弦谱、鼓组、来源与存储 |
| [src/ui/audio.css](../src/ui/audio.css) | 全局音频栏样式 |
| [src/ui/songs.css](../src/ui/songs.css) | 我的分轨页样式 |
| [tests/audio.spec.ts](../tests/audio.spec.ts) | E2E：所选输入跨页用于检测/记忆/回退、总音量持久与作用、Amp 预设 |
| [tests/songs.spec.ts](../tests/songs.spec.ts) | E2E：ccMixter 命名合成 ZIP 导入、静音独奏同步、鼓组对齐、A–B、删除、v2→v3 迁移 |
| [docs/decisions/ADR-0005-builtin-cc-stems.md](decisions/ADR-0005-builtin-cc-stems.md) | ADR：只内置协议允许转载的 CC 分轨（3 首），署名/改动/协议、按需加载不预缓存、分析估计与内存 |
| [public/stems/admiralbob-chardonnay-2007/ATTRIBUTION.txt](../public/stems/admiralbob-chardonnay-2007/ATTRIBUTION.txt) | 内置练习曲 Chardonnay 2007（CC BY-NC 3.0） 的署名、原页面、协议与改动说明；音频不属于项目代码许可 |
| [public/stems/admiralbob-chardonnay-2007/bass.mp3](../public/stems/admiralbob-chardonnay-2007/bass.mp3) | 内置练习曲 Chardonnay 2007（CC BY-NC 3.0） 的 bass 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-chardonnay-2007/drums.mp3](../public/stems/admiralbob-chardonnay-2007/drums.mp3) | 内置练习曲 Chardonnay 2007（CC BY-NC 3.0） 的 drums 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-chardonnay-2007/guitar.mp3](../public/stems/admiralbob-chardonnay-2007/guitar.mp3) | 内置练习曲 Chardonnay 2007（CC BY-NC 3.0） 的 guitar 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-chardonnay-2007/wailing-guitar.mp3](../public/stems/admiralbob-chardonnay-2007/wailing-guitar.mp3) | 内置练习曲 Chardonnay 2007（CC BY-NC 3.0） 的 wailing-guitar 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-slow-blues-cm/ATTRIBUTION.txt](../public/stems/admiralbob-slow-blues-cm/ATTRIBUTION.txt) | 内置练习曲 Slow Blues Backing Track in Cm（CC BY 3.0） 的署名、原页面、协议与改动说明；音频不属于项目代码许可 |
| [public/stems/admiralbob-slow-blues-cm/bass.mp3](../public/stems/admiralbob-slow-blues-cm/bass.mp3) | 内置练习曲 Slow Blues Backing Track in Cm（CC BY 3.0） 的 bass 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-slow-blues-cm/drums-rhodes.mp3](../public/stems/admiralbob-slow-blues-cm/drums-rhodes.mp3) | 内置练习曲 Slow Blues Backing Track in Cm（CC BY 3.0） 的 drums-rhodes 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-slow-blues-cm/lead-guitar.mp3](../public/stems/admiralbob-slow-blues-cm/lead-guitar.mp3) | 内置练习曲 Slow Blues Backing Track in Cm（CC BY 3.0） 的 lead-guitar 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-slow-blues-cm/rhythm-guitar.mp3](../public/stems/admiralbob-slow-blues-cm/rhythm-guitar.mp3) | 内置练习曲 Slow Blues Backing Track in Cm（CC BY 3.0） 的 rhythm-guitar 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-vocalist-sting-operation/ATTRIBUTION.txt](../public/stems/admiralbob-vocalist-sting-operation/ATTRIBUTION.txt) | 内置练习曲 Vocalist Sting Operation（CC BY 3.0） 的署名、原页面、协议与改动说明；音频不属于项目代码许可 |
| [public/stems/admiralbob-vocalist-sting-operation/bass.mp3](../public/stems/admiralbob-vocalist-sting-operation/bass.mp3) | 内置练习曲 Vocalist Sting Operation（CC BY 3.0） 的 bass 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-vocalist-sting-operation/drums.mp3](../public/stems/admiralbob-vocalist-sting-operation/drums.mp3) | 内置练习曲 Vocalist Sting Operation（CC BY 3.0） 的 drums 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-vocalist-sting-operation/keys-organ-rhodes.mp3](../public/stems/admiralbob-vocalist-sting-operation/keys-organ-rhodes.mp3) | 内置练习曲 Vocalist Sting Operation（CC BY 3.0） 的 keys-organ-rhodes 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-vocalist-sting-operation/lead-guitar.mp3](../public/stems/admiralbob-vocalist-sting-operation/lead-guitar.mp3) | 内置练习曲 Vocalist Sting Operation（CC BY 3.0） 的 lead-guitar 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [public/stems/admiralbob-vocalist-sting-operation/rhythm-guitar.mp3](../public/stems/admiralbob-vocalist-sting-operation/rhythm-guitar.mp3) | 内置练习曲 Vocalist Sting Operation（CC BY 3.0） 的 rhythm-guitar 分轨（单声道 96 kbps 转码，见 ATTRIBUTION） |
| [src/content/builtinStems.json](../src/content/builtinStems.json) | 内置 CC 练习曲目录：署名/协议/原页面、风格/调/BPM、各轨文件/角色/默认静音/大小、分析估计的起点与和弦谱及来源说明 |
| [src/content/builtinStems.test.ts](../src/content/builtinStems.test.ts) | 内置练习曲单测：协议白名单（拒绝 ND）、署名字段、磁盘文件大小、ATTRIBUTION 内容、和弦谱合法 |
| [src/content/builtinStems.ts](../src/content/builtinStems.ts) | 内置练习曲类型与校验（只允许 CC BY/BY-SA/BY-NC/BY-NC-SA）、NC 判断、按 id 查找与总下载大小 |
| [docs/decisions/ADR-0006-amp-fx-chain.md](decisions/ADR-0006-amp-fx-chain.md) | Amp 效果链决定：内置节点、固定顺序、交叉淡入启停、旧设置迁移为效果关闭、延迟未实测 |
| [src/audio/fx.test.ts](../src/audio/fx.test.ts) | 效果链纯函数测试：压缩/踏板/延迟/混响参数映射、削波曲线有界、旧存档迁移 |
| [src/audio/fx.ts](../src/audio/fx.ts) | 效果链纯描述：设置形状/范围/默认、逐字段校验迁移、参数映射与确定性混响脉冲 |
| [src/content/harmony.json](../src/content/harmony.json) | 和声练习内容：3 级 12 个原创和弦转换与和弦音练习（provenance original） |
| [src/content/harmony.test.ts](../src/content/harmony.test.ts) | 和声练习内容测试：按法/目标音可解析、中英文齐全、坏数据被拒、Jam 和弦谱深链接往返 |
| [src/content/harmony.ts](../src/content/harmony.ts) | 和声练习解析校验与 Jam 和弦谱深链接（jamFromDrill / jamChartHash） |
| [src/storage/harmonyProgress.test.ts](../src/storage/harmonyProgress.test.ts) | 自报干净速度进度测试：取最高值、丢弃未知 ID、坏数据报错 |
| [src/storage/harmonyProgress.ts](../src/storage/harmonyProgress.ts) | 和声练习自报进度（localStorage gt-trainer.harmony.v1）读写与校验 |
| [src/theory/harmony.test.ts](../src/theory/harmony.test.ts) | 和声纯函数测试：拍位/下一和弦、根音/三音/导音目标、指板窗口、最易按法、共同音 |
| [src/theory/harmony.ts](../src/theory/harmony.ts) | 和声练习纯函数：拍→当前/下一和弦、和弦音目标与指板位置、最易按法、共同音 |
| [src/ui/HarmonyView.tsx](../src/ui/HarmonyView.tsx) | #/harmony 页：级别/练习列表、节拍器跟和弦、按法与目标音指板、自报进度、打开 Jam |
| [tests/harmony.spec.ts](../tests/harmony.spec.ts) | 和声练习 E2E：预备拍后和弦推进、离页停声、自报进度刷新保留、练习→Jam、Pop 乐句 |
| [AI_START_HERE.md](../AI_START_HERE.md) | 给新 AI 编码助手的单文件接手说明：产品、命令、架构、存储、约束、已知限制与下一步 |
| [src/audio/stemPlayerStretch.ts](../src/audio/stemPlayerStretch.ts) | 多轨共享匹配位置的分块 WSOLA 保调慢放 |
| [src/storage/backup.test.ts](../src/storage/backup.test.ts) | 完整备份往返、损坏、非法引用和版本回归 |
| [src/storage/backup.ts](../src/storage/backup.ts) | 本机 ZIP 生成、摘要及数据校验、覆盖恢复与批量 WAV 下载 |
| [src/ui/BackupPanel.tsx](../src/ui/BackupPanel.tsx) | 今日页备份、影响预览和恢复确认，以及录音库共用的下载组件 |
| [src/ui/HarmonyListener.tsx](../src/ui/HarmonyListener.tsx) | 和声练习干声订阅、随拍切换判分目标与记录统计 |
| [src/audio/mixdown.test.ts](../src/audio/mixdown.test.ts) | 实测导出 PCM 的通道、帧对齐、增益、静音、独奏、缺失及预算保护 |
| [src/audio/mixdown.ts](../src/audio/mixdown.ts) | 同步 Jam 双路采集混音及分轨分块保调 WAV 导出 |
| [src/audio/cabinetIR.ts](../src/audio/cabinetIR.ts) | 箱体 IR 的 RIFF PCM 校验、无元数据封装、重采样与峰值保护 |
| [src/audio/toneFile.test.ts](../src/audio/toneFile.test.ts) | 音色版本、顺序、参数、重名以及 16/24 位脉冲响应边界测试 |
| [src/audio/toneFile.ts](../src/audio/toneFile.ts) | GT 音色 JSON v1 严格校验、导出与 ValhallaDelay 剪贴板参数映射 |
| [src/ui/ToneExchange.tsx](../src/ui/ToneExchange.tsx) | 共用音色交换面板：插件 XML、IR、JSON 和手动迁移预览与另存 |

计划中的目录与资源（如模型/采样）见 [AGENTS](../AGENTS.md)；不要把规划目录列成现有文件。
