# 系统架构 / Architecture

**Web PWA：理论、音频、存储及 Pages 已实现。** 当前层：

本地音色交换：全局和 Studio 的 `AmpControls` 共用 `ToneExchange`，同一组旋钮编辑隔离草稿。`toneFile.ts` 按固定效果顺序校验 JSON，或从 ValhallaDelay XML 提取两个归一化旋钮，确认后只追加自定义预设。`cabinetIR.ts` 解析短 WAV，`fx.ts` 校验内嵌 PCM，`AmpChain` 只在效果路径创建箱体卷积；全备份沿用原音频设置键，不新增存储表。格式和限制见 ADR-0006。

- `src/theory`：纯函数（无 DOM/React/音频）。`fretboard.ts`（找音 0–12 品）、`neck.ts`（0–24 品、根音列表、级数标签、频率）、`scales.ts`（14 种音阶、CAGED 窗口、3NPS）、`chords.ts`（音程、16 种和弦、按法搜索）、`keys.ts`（调内三/七和弦、罗马数字、进行解析、和弦→MIDI）、`tab.ts`（拍值、小节拆分、alphaTex 与纯文本 Tab、音符时间）。tonal 6.19.1 只在 theory 层内使用。
- `src/content`：`styles.json`、`progressions.json`、`phrases.json` 与 `index.ts` 校验器；加载时校验失败直接抛 `ContentError`，不静默默认。
- `src/practice`：找音会话、音阶把位测验、和弦构建测验、练耳出题/计分，随机数注入（`random.ts`）便于测试。
- `src/audio`：**仅输出**。`schedule.ts` 把和弦/进行/音符/乐句转换成纯数据播放计划（可单测）；`synth.ts` 用 Web Audio（三角波 + 低通 + 包络）在用户手势后 `resume` 播放。无麦克风、无 AudioWorklet、无识别。
- `src/ui`：`App.tsx` 保留找音页并通过 `Nav.tsx`（hash 导航，兼容 `/GT_trainer/` 子路径与离线）切到 `ModuleView.tsx` 的各模块页；`usePlayback.ts` 管理播放状态与高亮；`AlphaTabScore.tsx` 按需动态加载 alphaTab（仅渲染，`useWorkers=false`、播放器关闭，Bravura 字体通过 Vite `?url` 打包），失败时显示纯文本 Tab。视觉层：`styles.css` 的 `:root` 设计令牌（颜色/阴影/圆角/字体，`prefers-color-scheme: dark` 深炭色主题），其余 CSS 只引用变量；`App.tsx` 外壳为 `.shell` = `.sidebar`（品牌/语言/`Nav.tsx` 分组导航：练习/学习/录音）+ `main`，≥1024px 为左侧竖栏，手机为图标网格；`Icon.tsx` 提供 aria-hidden 描边 SVG 图标。
- `src/i18n`：原 `zh.json`/`en.json` 加上模块文案 `*.modules.json`，在 `index.ts` 合并；单测保证两种语言键一致。

后续职责边界保持不变。

## 1. 分层 / Layers

| 层 | 职责 | 边界 |
|---|---|---|
| Content / 内容数据 | JSON 音阶、和弦、指型、进行、原创乐句与来源元数据 | 不嵌入组件逻辑或依赖音频设备；格式见 [草案](CONTENT_GUIDE.md) |
| Theory / 理论引擎 | 音名/音程、音阶音、和弦组成、调内关系、指板映射 | 纯函数；封装 tonal；不依赖 UI、浏览器或存储 |
| Audio / 音频引擎 | 输入与权限、干声识别、湿声效果、节拍器/练耳播放、录音适配 | Web Audio + AudioWorklet；隔离浏览器与模型依赖 |
| Practice / 练习 | 出题、会话状态、计时、判分、进度与统计 | 消费理论结果和带时间/置信度的识别事件；不直接操作 DOM |
| UI / 界面 | 指板、谱面、练习控制、设备状态、反馈 | React；alphaTab 通过适配器消费内容，不成为理论数据源 |
| i18n / 国际化 | zh/en 界面与内容说明翻译 | UI 文案走翻译键；领域音名/级数由理论规则负责 |
| Storage / 存储 | 设置、练习记录、用户导入元数据、后续录音 | Dexie/IndexedDB，显式版本迁移（v1 `attempts` → v2 新增 `practiceLog`、`recordings` 元数据与 `recordingAudio` WAV 分表，旧数据保留）；偏好在 localStorage（逐项校验）；写入失败通过 `STORAGE_ERROR_EVENT` 可见；不等于云同步或永久备份 |

理论引擎与 JSON 内容可独立测试和复用；未来原生端不承诺直接执行所有 Web UI/音频代码。需要适配器或桥接实现平台功能。

## 2. 模块与信号链 / Module & Signal Flow

下图 15 个节点表示整体规划；仅理论/练习/UI/i18n 有最小实现。实线表示音频或主要数据流，虚线表示控制/查询；不代表每条边都承载音频。

```mermaid
flowchart LR
    content["JSON 内容"] --> theory["理论引擎"]
    theory --> practice["练习会话"]
    practice --> ui["UI"]
    i18n["zh / en"] --> ui
    ui -.-> practice
    practice --> storage["本地存储"]
    input["麦克风 / DI"] --> capture["输入采集"]
    capture --> dry["干声分支"]
    dry --> detect["识别"]
    detect --> practice
    dry --> effects["音箱 / 效果"]
    effects --> wet["湿声分支"]
    wet --> output["输出"]
    dry --> record["录音"]
    wet --> record
    record --> storage
    clock["节拍 / 练耳"] --> output
    practice -.-> clock
    ui -.-> capture
    ui -.-> effects
```

**核心链路**：输入 → 干声分支给识别；同一输入 → 音箱/效果 → 湿声 → 输出。节拍器、练耳音源与未来伴奏走输出侧，不直接送进识别。扬声器播放仍可能经麦克风回录，实测优先耳机。

录音适配器可分别保存干声和湿声，并保留采样率、通道数、时间基准与对齐信息；这只是架构能力规划，具体首版录音格式、双路存储开关与导出范围在 Phase 3 决定。

## 3. 音频执行边界 / Audio Execution

- 用户主动选择/授权输入后开始采集；输入不可用时保留纯理论和练耳入口，不用虚构输入继续评分。
- 单音检测从干声取得分析窗口；多音模型先产出音符/事件，再由理论与练习规则推断和弦。不把 Basic Pitch 输出直接当成“答题正确”。
- AudioWorklet 负责需要实时处理的工作；较重推理评估在 Worker 或合适异步路径执行。线程、TFJS 后端、拷贝成本和模型分块策略均待 spike。
- 练习事件区分音频时间、分析窗口和 UI 时间，节奏评分要先校准延迟。监听延迟、推理延迟、评分容差分别记录，不合并为单一常数。
- 监听默认关闭；启用前提示使用耳机，并支持即时静音。手机 PWA 不承诺低延迟音箱监听，桌面先验收。
- 采样率/声道协商、输入断开、AudioContext suspended、模型加载失败、低置信度和存储不足都有明确状态与恢复路径，不静默吞错。


### 音频上下文协调 / AudioContext coordination（已实现）

- 输入路径（仅指板页）：用户点击“开启麦克风”→ `getUserMedia`（关闭回声消除/降噪/自动增益，取干声）→ 每次新建的麦克风 AudioContext → AnalyserNode → pitchy McLeod（4096 样本窗、RMS 0.005 门限、清晰度 0.9、稳定 150 ms）→ 判分。不连接到 destination，不录音、不上传。停止、`pagehide`、页面隐藏或切换到其他模块时停止音轨并 close 上下文。
- 输出路径一：节拍器/跟拍提示音使用 `useMetronome` 内的常驻 AudioContext，look-ahead 调度；麦克风在节拍音附近（−15～+170 ms）屏蔽判分，避免把外放咔嗒声当成弹奏。
- 输出路径二：理论模块播放使用 `src/audio/synth.ts` 单例 AudioContext（点击内创建/resume），合成音由 `usePlayback` 调度并高亮；页面隐藏、`pagehide` 或卸载时停止。
- 三者不共享上下文：麦克风只与节拍器同页共存；切到其他模块会先释放麦克风并停止节拍器，因此模块播放时不会同时录音。iOS 上多上下文的路由/音量和上下文数量上限尚待真机验证；若实测有问题，再考虑合并输出上下文，而不是预先改动。
- 浏览器限制：音频必须由用户手势启动；iPhone 静音开关会让 Web Audio 无声；麦克风需 HTTPS/localhost；iOS Safari 无震动 API，网页无法驱动 Apple Watch，以视觉拍点和提示音替代；切到后台会暂停麦克风、节拍器与播放。

> **2026-12-11 更新（已发布 c2f2885）**（见 [ADR-0003](decisions/ADR-0003-global-audio-io.md)）：上面的“仅指板页”输入已改为**全局输入**——`AudioBar` 挂在 App 外壳，`useMicrophone` 在除录音室外的所有页面保持同一输入（练习页切换不重开），切后台/`pagehide`/关闭/进入录音室释放。链路：`getUserMedia(exact 已存设备 → 不可用回退默认)` → 声道选择 → 输入增益 → 干声 Analyser（pitchy 检测、电平/削波）；另一路 → Amp（`src/audio/amp.ts`）→ 监听增益（默认 0）→ master。所有上下文的输出都经 `src/audio/output.ts` 的 `outputNode(context)`（master GainNode，读取 `gt-trainer.audio.v1` 的总音量/静音，`setTargetAtTime` 实时更新）再到 destination；输入电平不受影响。

### 我的分轨 / User stems（已发布，见 [ADR-0004](decisions/ADR-0004-user-imported-stems.md)）

```text
ZIP(fflate)/多文件 → 过滤 __MACOSX/._*/非音频 → 文件名归类 → Dexie v3 songFiles(原始字节)
打开 → decodeAudioData →（手机 OfflineAudioContext 22.05 kHz 单声道）→ 内存预算检查
StemPlayer(一个 AudioContext)：每轨 BufferSource → 轨增益(静音/独奏/音量) → master
                             和弦谱鼓组(jamPlayer.synthDrum) → 鼓组增益 → master
全部 start(同一 when, 同一 offset)；A–B 循环用各轨自身 loopStart/loopEnd，鼓组按同一时钟分段排程；预备拍在 when 之前
```

`src/audio/stems.ts` 为纯函数（归类、增益、A–B、小节时间、鼓组事件、tap tempo、内存估算）。离开 `#/songs`、卸载、`pagehide` 关闭上下文；切后台停止播放。慢放按 ADR-0004 在同一时钟分块合成，不逐轨独立变速。

**内置 CC 练习曲**（[ADR-0005](decisions/ADR-0005-builtin-cc-stems.md)）：目录 `src/content/builtinStems.json`（经 `builtinStems.ts` 校验：只允许 CC BY/BY-SA/BY-NC/BY-NC-SA，署名字段齐全，文件与大小一致）；音频在 `public/stems/<id>/`（含 `ATTRIBUTION.txt`），Workbox 不预缓存。点击 → 逐轨 `fetch` 显示进度（可中止/重试）→ 解码 → 存入同一 `songs`/`songFiles` 表（`SongMeta.builtinId`）→ 打开并预填角色/静音吉他/BPM/调/估计的起点与和弦谱。切歌前 `closeCurrent()` 停止并清空播放器缓冲；React 状态只存时长与字节数，不持有 AudioBuffer，保证旧歌 PCM 在新歌解码前可回收。

### Amp 效果链 / Amp FX chain（已发布，见 [ADR-0006](decisions/ADR-0006-amp-fx-chain.md)）

```text
输入增益 ┬→ 干声检测（pitchy/和弦/起音，不经效果）
         └→ AmpChain: comp* → pedal(OD/Dist)* → HPF → drive(tanh 4x) → EQ 低/中/高 → cab LPF → level → delay+ → reverb+ → 监听/录音 → master(总音量)
```

`*` 串联级在效果与直通间等功率交叉淡入；`+` send 级只改湿声增益。纯参数映射/校验/迁移在 `src/audio/fx.ts`，预设在 `ampPresets.ts`，存储在 `storage/audioSettings.ts`（旧存档缺失的效果解析为关闭）。

### 和声练习 / Harmony drills（已发布）

`src/theory/harmony.ts` 计算目标与把位；`HarmonyView` 用 `jamChords` 解析练习，可经 `jamFromChart` 带入 Jam。`HarmonyListener` 只在显式勾选、输入开启且节拍器运行时订阅全局干声。四拍后按 `beatsPerChord` 更新目标，清除跨界候选；音级忽略八度，扫弦严格匹配已有开放和弦模板。置信不足不记错；有效结果进 Dexie `attempts`（`harmony`，`expectedMidi=-1`），时序是起音到最近拍点的估计。自报速度独立存 `gt-trainer.harmony.v1`。

## 可携带备份与音频

`backup.ts` 将 Dexie v3 六表和五个偏好键写入不压缩的 ZIP v1；清单及各二进制项用 SHA-256 查损坏，不是身份认证或加密。限制 256 MiB、清单 16 MiB；包含录音与所有本机分轨，整包在内存中处理，手机峰值可能超过包体数倍。恢复先验版本、结构、引用、WAV 格式及分轨大小和摘要，不保证目标浏览器支持原编码。用户核对数量、确认覆盖后，Dexie 事务内替换六表并写偏好；失败回滚并尝试恢复原偏好，补偿失败显式报警。两种存储不能跨崩溃原子提交，操作前请另存备份、关闭其他标签页。录音库 WAV ZIP 仅供下载，不能恢复。

### Studio 信号链 / Studio graph（Phase 3 最小子集，已发布）

`#/studio` 使用自己的 `StudioEngine`（`src/audio/studio.ts`），在用户点击内同步创建一个 AudioContext，与练习麦克风、节拍器、模块合成器互不共享；指板页的判分仍只用自己的干声输入。

```text
getUserMedia(无回声消除/降噪/AGC, channelCount ideal 2) → 声道选择(混合/1/2) → 输入增益 → Analyser(电平)
  ├─ 旁通增益 ─────────────────────────────────────────────┐
  └─ HPF 90 Hz → Drive 增益 → WaveShaper(tanh, 4x) → 低通(Tone) → Level ─┴→ fx
fx → 监听增益(默认 0) → destination
fx → AudioWorklet 采集(内联 Blob 模块, 2048 帧批次 + currentFrame) → 主线程拼接 → WAV/循环层
录音回放 → 录音音量 → destination；循环(AudioBufferSourceNode loop) → 循环音量 → destination
```

- 录音完成后（非静音）自动以 16 位单声道 WAV 写入 `recordingAudio`，元数据与 48 点真实波形峰值写入 `recordings`；只有事务完成才标记已保存。循环保存当前混音快照。库内播放逐条读取解码，经同一引擎的录音总线输出；点击时 `prepare()` 返回释放代次令牌（`releaseEpoch`，只在 `release` 时递增；开关输入用的 `generation` 不影响它），加载完成后令牌过期（离页/后台/卸载）则 `playClip` 拒绝，不重建引擎。离页/后台释放时一并停止。应用内切换模块与浏览器后退/前进（`hashchange`）前都由 `studioGuard` 确认未保存音频，取消时恢复 `#/studio`（不依赖 beforeunload 保存）。
- 录音记录效果后的声音（旁通即干声）；叠录按 baseLatency + outputLatency + 音轨 latency 估计对齐，未在真实设备校准。
- `visibilitychange`(hidden)/`pagehide`/离开模块：先 flush 采集保存已录内容，再停止所有声源、停止音轨并 close 上下文；监听复位为关闭。
- 不支持时明确提示：非安全上下文、无 getUserMedia/AudioContext、无 AudioWorklet、权限拒绝、无设备、设备占用/断开。WAV 用 Blob URL 下载；iOS 下载行为待真机核实。

### Jam 伴奏 / Backing track（已发布）

- 纯理论：`src/theory/jam.ts`（调内级数→和弦符号、移位、大小调切换、小节计时）；节奏型：`src/audio/jamPattern.ts`（各 groove 的鼓/贝斯/comping 事件，纯函数）；内容：`src/content/jam.json`（预设）与 `jamSongs.json`（参考乐曲元数据，带 provenance 与来源 URL）。
- `src/audio/jamPlayer.ts` 在 `StudioEngine` 的同一 AudioContext 上前瞻合成。`backingGain` 接总音量；Jam 录音时另接同一采集 worklet 的第二输入。第一输入为吉他干声，独立存入录音库。`captureRange` 同帧裁剪，`JamMix` 分块生成临时单声道 PCM16 混音。离开 Jam 或新录音替换时释放下载链接，不向备份加表。见 ADR-0003。
- `StemPlayer.exportMix` 复用 `stemGains` 及 `StemStretch`，直接从当前单声道缓冲分块输出 WAV；参数变化、播放或切歌卸载 `SongExport`，取消旧任务并撤销链接。生成不经设备输出，不修改原文件。见 ADR-0004。
- `useStudio` 的 `onRelease` 监听在离页/后台/卸载释放时停止并丢弃播放器；Jam 与录音室共用 `studioGuard` 的未保存音频确认。自建进行存 localStorage（`src/storage/jamLibrary.ts`，逐项校验、上限 50），不改 Dexie 版本。
- **参考乐曲推荐（已发布）**：`src/theory/progressionMatch.ts`（纯函数：把当前和弦与曲段级数比较，保留顺序与大小/属七等性质，按同型/循环起点/延长/骨架/片段分档，返回移调半音数）→ `src/content/songRecommend.ts`（对 `jamSongs.json` 中带来源的曲段 `harmony` 打分；`formOnly` 曲段只有曲式证据，整体循环吻合时单列“同曲式参考”，不进入同进行档；无曲段和声的只按调式/风格进入“灵感”）→ `src/ui/SongRecommendations.tsx`（当前匹配结论只由动态理由生成，歌曲静态文案只写曲目本身事实）。输入来自 `JamView` 实际解析的和弦，与预设/来源无关。
- **乐句课程（已发布）**：`phrases.json` 每条带 `part`（1/2）、`difficulty`、`prerequisite`、`lessonKey`（解析时校验先修存在、小节数能被和弦数整除，保证伴奏和弦与谱面小节对齐）；课程文本在 `*.modules.json` 的 `content.lessons`。进度（当前课/步骤/练习速度、自报已练过）存 localStorage `gt-trainer.phrases.v1`（`src/storage/phraseProgress.ts`；`bpm` 可选，兼容旧数据），不动 Dexie/attempts/录音。路由 `#/phrases?id=&step=&bpm=` 用 `history.replaceState` 同步；当前练习速度是播放、进 Jam（`bpm`）与 Jam 返回（`step=apply&bpm=`）的唯一来源，换步骤/速度先停止示范播放。
- 设备检查（`src/ui/DeviceCheck.tsx`、`src/audio/deviceCheck.ts`）读取 `MediaStreamTrack.getSettings()` 与 AudioContext 的 baseLatency/outputLatency，左右声道各一个 Analyser 计算峰值以提示单侧输入；诊断文本不含设备 ID 和设备名（统一写“Audio input”及声道数，因设备名可能被用户改成个人名字）；界面上显示的设备名中的所有格人名被替换。延迟均为浏览器估计，未实测。

## 4. 数据与兼容 / Data & Compatibility

内容标识稳定且带 schemaVersion；具体 JSON Schema、运行时校验、存储表和版本迁移仍未实现。练习记录引用内容 ID/版本，避免内容更新后无法解释旧统计。

中英切换不修改音高身份或练习结果。界面展示的等音拼写保留调性语义，不能只靠 MIDI 编号决定写 C# 还是 Db。

当前无调性上下文的找音题以 C/C#/…/B 作为统一 pitch class 拼写，支持常见降号等音归一化；所有弦/八度合法位置均接受。标准调弦 MIDI（1→6 弦）为 64/59/55/50/45/40，仅允许 0–12 品，错误边界抛出 RangeError；不以默认值掩盖无效输入。题目/计数只在内存，初始 E，下一题随机但不重复上题；切语言独立于练习状态。

GitHub Pages 部署为静态 Web：Vite base、manifest start_url/scope 固定 `/GT_trainer/`，无路由器；本地生产预览已验证资源与缓存后断网重新加载。Workbox 预缓存 JS/CSS/HTML/manifest/原创 PNG 图标与 Bravura woff2（加入 alphaTab 后约 1.9 MiB；alphaTab 主块约 1.25 MB 为懒加载但仍预缓存以便离线看谱；其 worker 块未使用，已用 `globIgnores` 排除），只为此子路径导航提供 index.html；首次安装接管页面，更新等待用户确认，不自动重置正在练习的数据。重新加载本身会清空内存状态；浏览器可能清理缓存。Pages 已发布，真机安装及版本更新仍待验收。较大音频模型不默认全部离线缓存。

默认数据留在设备本地；不规划强制账户服务。导出/备份、容量提示和隐私控制随实际存储功能落实；浏览器数据可能被清理。

## 5. 后续原生边界 / Future Native Shell

只有当手机低延迟监听的实际需求和 Web 测量结果支持投入时，才评估 Swift 原生或 WKWebView + 原生音频桥接。可复用理论语义、内容格式、练习规则与测试样例；输入/音频调度/模型后端需要平台适配。

选择与后果见 [ADR-0001](decisions/ADR-0001-web-first.md) 和 [ADR-0002](decisions/ADR-0002-tech-stack.md)。本阶段不创建原生工程，不依赖 Apple Developer 账号。
