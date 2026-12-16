# AI_START_HERE — 给新 AI 编码助手的接手说明

> 用户会把整个仓库 clone 给你，并只发这一个文件。读完它你就应该能继续开发。
> 本文是**入口和摘要**，细节以链接的文档为准；如有冲突，以代码和 `git log` 为准，并在 [docs/HANDOFF.md](docs/HANDOFF.md) 记录。
> 2026-12-16：本版在 `81958a0` 基础上加入 WAV 混音导出、音色交换和箱体 IR。仅快进 `main` 发布；实际部署版本见 [Pages 运行记录](https://github.com/yiliang23333/GT_trainer/actions/workflows/pages.yml)。

## 0. 与用户沟通

- 用户用**中文**交流，请用中文回复；代码、提交信息、标识符用英文。
- 用户是电吉他学习者，也是本项目唯一所有者。个人公开仓库，作者邮箱用 `yiliang23333@users.noreply.github.com`，不要用公司邮箱。
- **未经用户明确同意，不提交、不推送、不部署、不建 PR、不改仓库设置。** 获准后小步提交，一事一提交。

## 1. 产品是什么

GT Trainer：移动优先、桌面可扩展的**电吉他练习 PWA**，把理论 → 指板 → 真实弹奏反馈 → 风格应用 → 音色/录音/伴奏串成练习闭环。

- 平台：**只做 Web**（不做原生 App/TestFlight/Watch）。iPhone Safari「添加到主屏幕」优先；兼容 Intel 与 Apple Silicon Mac 的 Chrome/Safari。
- 语言：中文 / English 双语，所有界面文案走 i18n。
- 线上：<https://yiliang23333.github.io/GT_trainer/>（子路径 `/GT_trainer/`）。
- 无账号、无服务器、无遥测；所有练习数据与录音只存在本机浏览器。
- 背景愿景见 [docs/VISION.md](docs/VISION.md)。

## 2. 先读这些（按顺序）

1. [AGENTS.md](AGENTS.md)：协作规则、命令、禁止事项（所有 AI 共用；[CLAUDE.md](CLAUDE.md) 只是指向它）。
2. [docs/HANDOFF.md](docs/HANDOFF.md)：§0 是最近一轮做了什么、验证结果、风险位置；越往下越旧。
3. [docs/FILE_INDEX.md](docs/FILE_INDEX.md)：每个文件的一句话说明（找文件先看这里）。
4. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：分层、音频图、存储。
5. [docs/ROADMAP.md](docs/ROADMAP.md)：阶段、已做/未做。
6. ADR（[docs/decisions/](docs/decisions/)）：0001 Web 优先、0002 技术栈、0003 全局音频输入/输出、0004 用户导入分轨、0005 内置 CC 分轨、0006 Amp 效果链。
7. 写教学内容前读 [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md)；碰音频/依赖前读 [docs/RESEARCH.md](docs/RESEARCH.md)；声卡真机清单见 [docs/HARDWARE_TEST_PRESONUS.md](docs/HARDWARE_TEST_PRESONUS.md)。

## 3. 技术栈与目录

React 19 + TypeScript（strict）+ Vite 8 + vite-plugin-pwa；i18next；pitchy（单音检测）；tonal（理论）；Dexie（IndexedDB）；@coderline/alphatab（六线谱，懒加载）；fflate（ZIP 导入）；Vitest + Playwright。版本锁在 `package-lock.json`；**不要随意加依赖**，确需时核实许可证并更新 `public/third-party-notices.txt`。

```text
src/theory/    纯函数：音程/音阶/和弦/调/指板/Tab/和声练习/进行匹配（不得依赖 React、DOM、音频、数据库）
src/content/   JSON 教学内容 + 解析校验（乐句、进行、风格、Jam 预设、参考乐曲、和声练习、分轨来源、内置分轨）
src/audio/     Web Audio：输入、检测、Amp/效果链、总音量、节拍器、合成、Jam 播放、分轨播放、录音室 DSP
src/practice/  练习会话、判分、题目生成、统计、调音提示保留
src/storage/   Dexie 数据库与 localStorage 偏好/进度
src/ui/        页面与组件（每个路由一个 *View.tsx）、hooks（useMicrophone/useStudio/useMetronome…）
src/i18n/      zh/en 资源（按组分文件，见 §6）
tests/         Playwright E2E（*.spec.ts）；单测与源码同目录（*.test.ts）
public/        图标、third-party-notices.txt、stems/（内置 CC 分轨音频与署名）
scripts/       file-index.mjs（生成/检查 FILE_INDEX）
.github/       workflows/ci.yml、workflows/pages.yml
```

## 4. 安装、运行、测试（准确命令）

需要 Node 24.x / npm 11.x（`package.json` engines 限定）。

| 目的 | 命令 |
|---|---|
| 安装（按 lockfile） | `npm ci` |
| 开发服务器 | `npm run dev`，打开 `http://127.0.0.1:5173/GT_trainer/` |
| 类型检查 | `npx tsc --noEmit` |
| 单元测试 | `npm run test`（= `vitest run`） |
| 生产构建（含 tsc） | `npm run build` |
| 本地预览构建 | `npm run preview` |
| 文件索引检查（CI 同款） | `npm run docs:check` |
| 新增/删除文件后重建索引 | `npm run docs:index`，然后把新行的 TODO 说明补成一句话 |
| 安装 E2E 浏览器 | `npx playwright install chromium` |
| E2E | 先 `npm run build`，再 `npm run test:e2e`（会在 4173 端口起 preview；项目为 `mobile-chromium` 与 `desktop-chromium`） |

E2E 用伪造的媒体流/合成音频，不联网、不下载真实曲目。4173 被占用时可复制 `playwright.config.ts` 改端口用 `npx playwright test -c <副本>`，副本**不要提交**（放进 `.git/info/exclude`，否则 `docs:check` 会报未登记文件）。

## 5. 已实现功能与位置

路由是 URL hash，无路由器；列表见 `src/ui/Nav.tsx` 的 `VIEWS`。旧深链接必须保持可用。

| 路由 | 功能 | 主要文件 |
|---|---|---|
| （空 hash） | 今日首页：10 题短练、薄弱音复练、音阶一遍、练耳 5 题 | `TodayView.tsx`、`practice/goals.ts` |
| `#/fretboard` | 指板找音：调音器 + 听弹奏判分（默认）/点击作答；节拍器、跟拍、题型范围、统计；「听我练」音阶/节奏/和弦（实验） | `ModuleView.tsx`、`TunerPanel.tsx`、`PlayAlongPanel.tsx`、`audio/pitch.ts`、`audio/tracker.ts` |
| `#/scales` | 音阶与指型（CAGED/3NPS）、风格推荐、测验 | `ScalesView.tsx`、`theory/scales.ts` |
| `#/chords` | 和弦构建与按法、测验 | `ChordsView.tsx`、`theory/chords.ts` |
| `#/keys` | 调内和弦与进行，合成播放 | `KeysView.tsx`、`theory/keys.ts` |
| `#/harmony` | 和弦转换与和弦音练习：3 级 12 个原创练习，自报“干净速度”，可带进 Jam | `HarmonyView.tsx`、`theory/harmony.ts`、`content/harmony.json` |
| `#/ear` | 练耳：音程/和弦性质/进行 | `EarView.tsx`、`practice/ear.ts` |
| `#/phrases` | 原创风格乐句（Part 1 基础语汇 / Part 2 和声应用），alphaTab 谱、示范播放、慢练、带速度进 Jam；`?id=&step=&bpm=` | `PhrasesView.tsx`、`AlphaTabScore.tsx`、`content/phrases.json` |
| `#/jam` | 合成伴奏（鼓/贝斯/和弦）、风格预设、自建进行、当前和弦与可用音阶、录吉他干声、按当前进行推荐参考乐曲（仅元数据+搜索链接） | `JamView.tsx`、`audio/jamPlayer.ts`、`theory/jam.ts`、`theory/progressionMatch.ts`、`content/jamSongs.json` |
| `#/studio` | 录音室：输入/声道、电平、Amp 效果链、录音/回放/WAV 导出、Looper、本机录音库、设备检查 | `StudioView.tsx`、`useStudio.ts`、`audio/studio.ts`、`DeviceCheck.tsx` |
| `#/songs` | 我的分轨：导入用户自己的 ZIP/多文件，静音/独奏/音量、A–B、预备拍、按小节和弦、鼓组；3 首内置 CC 练习曲（点按下载、存本机） | `SongsView.tsx`、`audio/stems.ts`、`audio/stemPlayer.ts`、`content/builtinStems.*` |

全局：顶部 `AudioBar.tsx`（输入开关、电平/削波、总音量、Amp 预设与效果面板），所有页面可见。

## 6. 音频架构与存储（改动前必读 ARCHITECTURE 与 ADR-0003/0006）

- **输入**（`useMicrophone.ts`、`audio/microphone.ts`）：只在用户点击后 `getUserMedia`；记住设备，不可用回退并提示；关闭语音处理（回声消除/降噪/自动增益）。切后台、`pagehide`、点关闭、进录音室时**释放**。保留 `releaseEpoch` 与输入 generation 语义（防重复打开/迟到的权限结果）。
- **检测只用干声**：输入增益 → 干声 Analyser（pitchy）。Amp/效果只在**监听支路**，绝不用湿声判分。
- **Amp 效果链**（`audio/amp.ts` 的 `AmpChain`、`audio/fx.ts` 纯参数映射、`audio/ampPresets.ts`）：压缩 → 过载/失真 → Amp 增益/音色 → 三段 EQ → 延迟（反馈 ≤0.85）→ 混响；各自可开关。预设 Clean/Blues/Crunch/Classic Rock/High Gain，可微调、恢复、存自定义（≤8）。监听默认关；像内置麦克风时开监听需二次确认（防啸叫）。**未测量真实延迟，不要宣称零延迟。**
- **总音量**（`audio/output.ts` 的 `outputNode(context)`）：每个 AudioContext 的输出都经 master 节点；默认 100% 不改原响度，可静音，不影响输入电平。新增任何发声都必须接到这里。
- **新增效果**：压缩前可开无前瞻噪声门；EQ 后可选原版、开放、封闭箱体。旧设置默认门关、原版。见 ADR-0006。
- **分轨播放**（`audio/stemPlayer.ts`）：同一 AudioContext 定时；手机解码为 22.05 kHz 单声道，切歌先释放旧缓冲。内置与导入分轨暂停后可选 50%–100%；`stemPlayerStretch.ts` 共享 WSOLA 偏移，不用变调的 playbackRate。超预算/跟不上时提示并停止。见 ADR-0004。
- **备份**：今日页 `BackupPanel.tsx` 导出/恢复 ZIP（`storage/backup.ts`，六表、五组设置、所有已存音频，含内置曲，256 MiB 上限）。未加密勿公开；预览确认后替换，不合并。录音库单条 WAV 和批量 ZIP 不是完整备份。
- **离页释放**：离开 Jam/Studio/Songs、切后台、卸载要停止发声并关闭上下文；Studio 有未保存音频时离开需确认（`studioGuard.ts`）。
- **IndexedDB**（`storage/db.ts`，库名 `gt-trainer`，当前 v3）：`attempts`、`recordings`、`recordingAudio`、`practiceLog`、`songs`、`songFiles`。**只做加表式升级，迁移不能丢旧数据**，并加迁移测试。
- **localStorage 键**：`gt-trainer.prefs.v1`（语言、指板设置）、`gt-trainer.audio.v1`（设备、增益、总音量、Amp/效果/自定义预设）、`gt-trainer.phrases.v1`（乐句课程进度）、`gt-trainer.jam.v1`（自建进行）、`gt-trainer.harmony.v1`（和声练习自报进度）。解析要逐字段校验、坏数据回退默认且读写失败要可见。

## 7. 内容与数据：如何新增

- 内容是 JSON + 同目录 `.ts` 解析校验 + 测试；理论、内容、UI 解耦。
- **乐句**：`src/content/phrases.json`（`part` 1/2、`difficulty`、`prerequisite`、`lessonKey`，小节数须能被和弦数整除）；课文在 `src/i18n/{zh,en}.modules.json` 的 `content.lessons`。不改已有乐句 ID（深链接）。
- **进行/风格**：`progressions.json`、`styles.json`；Jam 预设 `jam.json`。
- **和声练习**：`harmony.json`（+ `harmony.ts` 校验每个和弦有按法与目标音）。
- **参考乐曲**：`jamSongs.json`，只存元数据、有来源的曲段和声与 https 搜索链接（白名单主机）；不确定的事实宁可不写。
- **Amp 预设**：`src/audio/ampPresets.ts`，用原创通用名，不冒用品牌型号。
- **音色交换**：全局和 Studio 共用 `ToneExchange.tsx`；`audio/toneFile.ts` 处理 GT JSON v1 与 ValhallaDelay 剪贴板 XML（延迟 Mix/反馈位置近似，时间手调）。`audio/cabinetIR.ts` 处理有使用权的单声道 16/24 位 WAV 箱体 IR，≤200 ms/64 KiB，随音色及本机备份保存。不运行 Logic/AU/VST，不把演奏录音当 IR。见 ADR-0006。
- **i18n**：`src/i18n/` 按组：`zh/en.json`（外壳）、`*.modules.json`（理论模块与内容）、`practice.*`、`studio.*`、`jam.*`、`audio.*`、`songs.*`。**zh/en 键必须一致**，各组顶层键不得重名（浅合并）；有测试守护。音名/和弦符号按领域规则显示，不当普通文案翻译。

## 8. 发布与部署

- `ci.yml` 每次 push/PR 跑 docs:check、单测、构建、移动和桌面 Chromium，失败保留 trace。Pages 独立运行，不等待 CI；本版本 `pages.yml` 只允许 `main` push 或手动选 `main` 部署。旧分支可能仍有历史 workflow，勿触发。
- 获授权且本地全部通过后，核对个人仓库 origin、工作树与待推差异，`git fetch origin` → `git merge-base --is-ancestor origin/main HEAD` 成功才 `git push origin HEAD:refs/heads/main`。**只快进 main，分叉停下报告，不强推、不更新历史分支**。
- 核对提交 SHA、CI 和 Pages 结果，以及公网实际加载的 `assets/index-*.js` 与构建一致，不能只看 HTTP 200。
- PWA：Workbox 预缓存 JS/CSS/HTML/图标/字体；**大音频（`public/stems/`）不预缓存**，按需下载后存 IndexedDB。已安装用户需在页内更新提示确认才换新版。

## 9. 关键约束与禁区

- 不嵌入/复制受版权保护的歌曲谱、Tab、歌词、录音、伴奏，或 Guitar Playback 等付费课程内容；不能因为网上可下载就重新分发。乐句、进行、练习必须**原创**；可以引用曲名与经核实的通用和弦进行事实并给链接。
- 内置音频只限已核实可转载的 CC 协议（BY/BY-SA/BY-NC/BY-NC-SA，**不含 ND**），必须带完整署名、原页链接、协议链接与改动说明（`public/stems/<id>/ATTRIBUTION.txt`，`builtinStems.ts` 有测试守护）；NC 限制在界面明示。这些音频不属于项目代码许可。外部来源（Cambridge MT、Karaoke Version 等）只给链接，不代下载。
- 用户导入的文件只在本机，不上传；不自动开麦、不自动播放；监听默认关。
- 识别结果要区分无输入/低置信/拒绝授权/设备断开，不伪装成答错或成功；自报进度不能伪装成自动评分。
- 不提交密钥、令牌、含凭据 URL、录音或个人练习数据；诊断文本不得含设备原名等可能的个人信息。
- 不擅自添加 LICENSE（无 LICENSE ≠ 公共领域）；新依赖须核实许可证并写入 third-party-notices。
- 手机宽度（320/390）可用、键盘可操作、反馈不只靠颜色；浅/深色主题都要可读。

## 10. 已知限制与未验证项

- 用户反馈基础功能在真机基本正常，设备未指明；分轨尚未真机测。iPhone Safari、Intel Mac、PreSonus 的分项验收仍待完成。合成输入不作硬件证据。
- 效果链与监听的**真实往返延迟**、iPhone CPU 占用、实际听感、削波/啸叫未测；Looper/录音对齐只用了浏览器报告的延迟估计，未做环回校准。
- Playwright WebKit（Windows）加载内置分轨 Slow Blues 曾超时，原因未查——不代表 Safari 结果。
- 旧偶发 E2E 已改：Tap 使用受控时钟，设备流程等待识别重新就绪及实际录音状态。若回归先查 CI trace。
- 内置曲 Slow Blues 第 9–10 小节是 Gm 还是 G7 未确认；Vocalist 的调式来源未注明。
- `HarmonyListener.tsx` 可选实时判分：四拍预备后按当前和弦判单音目标或受支持的开放和弦，低置信不计，结果进 `attempts`。时序仅估算；不代替自报干净速度。
- `alphaTab` chunk 约 1.25 MB，构建会有 chunk 体积警告（已知、可接受）。

## 11. 建议的下一步（按优先级，需用户确认后再做）

1. **真机验收与阈值调整**：按 HANDOFF §5 与 HARDWARE_TEST_PRESONUS 在 iPhone/Mac/PreSonus 上记录检测准确率与延迟，据此调 `audio/tracker.ts` 的 `DEFAULT_TRACKER` 并加手动延迟校准。
2. 排查 WebKit 内置分轨加载超时，实测慢放瞬态、CPU 与大备份内存峰值。
3. 在真吉他上核对和声判分的误判和拒判率。
4. 效果扩展：先测已有箱体 IR 的 iPhone CPU 与延迟；调制类仍待评估，必要时检测迁移到 AudioWorklet。
5. Studio 后续：波形、量化、多轨。现有 Jam 在当前录音重录或离页前可下载 Solo 或同步混音；只有 Solo 入库。分轨页暂停后按光标到结尾或 A–B 一遍导出当前混音，支持保调慢放，不含附加鼓组。见 `src/audio/mixdown.ts`、ADR-0003/0004；优先验证 iPhone 大文件下载。

## 12. 你的工作方式

1. 开工前：`git status`、`git log --oneline -5`、`npm ci`、`npm run test`，确认基线是绿的；读 HANDOFF §0。
2. 不清楚就问用户；与已有 ADR 冲突时先说明并取得确认，不静默换栈或扩大范围。
3. 小步实现，理论逻辑写纯函数并加聚焦单测；关键用户路径加 E2E；新行为的测试应能在旧实现上失败。
4. 每次改动后至少跑：`npx tsc --noEmit`、`npm run test`、`npm run build`、`npm run docs:check`，以及相关 E2E。
5. **每次工作结束必须更新** [docs/HANDOFF.md](docs/HANDOFF.md)（做了什么、没做什么、实际跑过的检查与结果、未验证项、下一步、Git/推送状态）和 [docs/FILE_INDEX.md](docs/FILE_INDEX.md)；涉及架构/命令时同步 ARCHITECTURE、ROADMAP、AGENTS、ADR 和本文件。未运行的检查写“未运行”，不把本地完成说成已部署。
6. 提交、推送、部署、PR 必须等用户明确同意。
