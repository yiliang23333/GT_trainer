# 项目交接 / Handoff

更新：2026-12-16。先读 [AI_START_HERE](../AI_START_HERE.md)、[AGENTS](../AGENTS.md)、本节、[ROADMAP](ROADMAP.md)、[ARCHITECTURE](ARCHITECTURE.md) 与 ADR。每次结束同步交接和 [FILE_INDEX](FILE_INDEX.md)。

## 0. WAV 导出、音色交换与箱体 IR

基线 `81958a0`。本版合入两批功能；经用户授权，只普通快进 `main`，不改旧分支和环境配置。部署状态见同一提交的 [CI](https://github.com/yiliang23333/GT_trainer/actions/workflows/ci.yml) 与 [Pages](https://github.com/yiliang23333/GT_trainer/actions/workflows/pages.yml)。`main` 上的工作流限 `main`，环境仍允许旧 fretboard 分支，不代表旧工作流已被禁用。

发布前验证：`npx tsc --noEmit`、`npm run test`（244/244）、`npm run build`（仅体积警告）、`npm run docs:check`（227 文件）和 `npm run test:e2e -- --project=mobile-chromium --project=desktop-chromium --workers=2 --trace=retain-on-failure`（162/162）通过。Logic/实际插件、物理 iPhone Safari、声卡环回延迟与长录内存仍待验收。

全局 Amp 与 Studio → 音色导入 / 导出：GT JSON v1 可携带完整效果参数与短 WAV 箱体 IR，不带设备、整链旁通或录音。ValhallaDelay 原生剪贴板 XML 可粘贴或选文件，仅近似映射 Mix / Feedback，时间需手调；其他 DAW 可对照参数编辑，不能运行 Logic Patch 或 AU/VST。保存后手动选择新预设；上限 8 个，不覆盖同名。格式及官方依据见 ADR-0006。

候选阶段另用移动/桌面 Chromium 针对性覆盖 IR 独立导入导出、完整 ZIP 回滚与恢复、0.25 脉冲湿声衰减 10–14 dB、干声表头及混音。4184 预览中，深色 320 中文、390/1440 英文实际导入合成 XML 并保存，无横向溢出。

### WAV 混音下载

Jam 展开录音，戴耳机录一段，停止后可分别下载 Solo 或当前录音与当时 Jam 的混音。只有 Solo 进库和备份。请在重录或离页前下载混音，旧录音不猜伴奏。实测浏览器出现过重复 128 帧和时钟跳变；同一 worklet 双路按帧去重，≤250 ms 的前跳填等长静音并提示，无法保证同步则禁用混音。Jam 混音 PCM 限 20 MB。见 ADR-0003。

分轨暂停、关闭附加鼓组，在混音器下方生成再下载当前可听轨道 WAV。光标至末尾或完整 A–B 一次，保留 50%–100% 速度，超幅提示。24 轨，WAV 手机 32 MB/桌面 96 MB；含解码、工作块和双份文件的预算见 ADR-0004。无持久化混音、无新依赖。

核对真实下载、录音库 Solo PCM 不变、从混音反推出伴奏并与采集帧逐样比对、220 Hz 合成轨 50% 导出时长及 RMS。另在 390 宽 Chromium 打开内置 Slow Blues，50% 整曲生成 22.05 kHz WAV（24,828,344 字节），1 秒 A–B 生成 2 秒 WAV。自动化不代表硬件验收。

`npm run docs:check` 通过（223 文件）。本地预览 `http://127.0.0.1:4183/GT_trainer/#/songs`，入口 `index-tSCz2vdj.js`。

## 历史：练习、音色、数据迁移与 main 发布

基线 `67e8487`。`8c0d9cf` 限制新版 Pages 只接受 main push 或在 main 手动部署；`280e9b7` 在 CI 加移动/桌面 Chromium 和失败 trace。只快进 main，不同步其他分支或更改远端设置。旧分支仍可能有旧工作流，勿手动触发。CI 与 Pages 独立，以目标 SHA 的两项 Actions 结果及公网脚本核对发布，不以本地测试代替。

- `b0ca797` 监听支路无前瞻门与箱体选项，旧设置默认门关、原版。`cf2b1fc` 和声页可勾选实时判分，复用主动开启的干声，当前目标音或支持的开放和弦才判，拒判不记错；本机统计和自报干净速度分开。
- `27d0e57` 今日页下载完整 ZIP、校验并预览覆盖影响；含六表、五组设置、录音与已下载分轨，未加密，256 MiB 上限。恢复是替换，不是合并；先备份目标端并关闭其他标签页。录音库另有单 WAV 和批量 WAV ZIP。
- `ea91575` 分轨暂停后选 50%–100%，共享时间轴 WSOLA，超预算或排程失败明确停止。合成音双轨渲染：3 秒在 50%/75% 下为 6/4 秒，220/440 Hz 误差不超过 0.75 Hz，对齐瞬态轨间差 0 样本。不能推断真机性能。
- Tap 原测试把点击调度耗时算入拍间隔，改为先验证真实闪拍，再用受控时钟验证 120 BPM。跨模块测试改等音高识别重新就绪、实际录音时长/电平及循环音频时钟，不靠固定等待；两项目重复 3 次共 12/12。首次全量 152/154：分轨独奏渲染先于异步持久化，立即刷新在两项目均丢最后一次变更。`bfc8882` 改为确认 IndexedDB 已写入再刷新，保留重载后断言，另测不支持的横按与开放 C 扫弦。
- 用户反馈基础功能在真机基本正常，设备未指明。分轨尚未真机测试；下一步核对 iPhone 慢放和大包内存、Windows WebKit 加载超时、Mac/PreSonus 的监听延迟、削波和识别可靠性。未做硬件环回校准或全和弦识别。
- 发布前本地：`npx tsc --noEmit`、`npm run test`（233/233）、`npm run build`（仅已知大块警告）、`npm run docs:check`（221 文件）、`npm run test:e2e -- --project=mobile-chromium --project=desktop-chromium --workers=2`（156/156，无重试）通过。另用 Chromium 手机视口依次加载三首本地真实内置曲，50% 播放约四秒，原曲进度分别 2.0/1.9/2.0 秒；导出并重新选择 ZIP 后预览显示三首、32.8 MiB。非听感或实机结论。
- Git：本文随功能提交准备首次发布至 `main`；截至写入时远端仍为 `67e8487`。用户已授权本次仅 main 快进；发布结果请查 [CI](https://github.com/yiliang23333/GT_trainer/actions/workflows/ci.yml) 和 [Pages](https://github.com/yiliang23333/GT_trainer/actions/workflows/pages.yml)，下文多分支发布流程均为历史。

## 历史：Amp 效果链、和声练习与基础乐句（已推送并部署）

基线 `22cf88d`（已发布）。提交：`6b9ba90`（效果链）及其后的内容/和声提交（见 `git log`）。**已发布**：`1365eb503ac6234464926d532333ff34fa6d1c8c` 于 2026-12-14 经用户授权自 `22cf88d` 普通快进推送到 main、yizu-degi-phase-one-fretboard、yizu-degi-phase-one-theory-modules（无强推）；CI 三分支（runs 49248408200 / 49248407756 / 49248407703）与 Deploy GitHub Pages（run 49248407726）均 success；公网返回 200，index 脚本与本地构建内容一致（换行规范化后），含 `#/harmony` 与效果链。发布前全量 E2E 142 项中 141 通过，唯一失败为未改动的节拍器用例（`tools.spec.ts:26`，单独 `--repeat-each=4` 8/8 通过，判为并行时序偶发）。本说明为其后的纯文档提交。决策：[ADR-0006](decisions/ADR-0006-amp-fx-chain.md)。

- **Amp 效果链**（`src/audio/fx.ts` 纯函数、`amp.ts` 的 `AmpChain`、`AmpControls`）：增益/音色、三段 EQ、压缩（sustain/level，自动补偿）、过载/失真踏板（gain/tone/level）、延迟（时间/反馈≤0.85/混合）、混响（衰减/混合，确定性脉冲），各自独立开关，面板“效果”分组简洁可折叠。预设 Clean/Blues/Crunch/Classic Rock/High Gain，微调显示“已修改”、可恢复、可保存整条链为自定义（≤8）。旧 `rock`/`heavy` 预设迁移到 Classic Rock/High Gain，`lead` 保留原值为“已修改”；旧存档缺失的效果解析为关闭，升级后听感不变。全局栏和录音室共用；音高检测仍是效果前干声；总音量仍在链后；输入权限/释放生命周期未改。
- **和声练习 `#/harmony`**（`src/theory/harmony.ts`、`src/content/harmony.{json,ts}`、`src/ui/HarmonyView.tsx`、`src/storage/harmonyProgress.ts`）：3 级 12 个原创练习——L1 开放和弦转换（Em↔G、C↔G、A–D–E、Am–Dm–E），L2 两拍一换的 Pop 轴心、12 小节 A 布鲁斯、F 横按、混合利底亚摇滚，L3 根音/三音/ii–V–I 导音（指板窗口内标出目标音与根音，文字列出音名+级数，不只靠颜色）。节拍器预备一小节后显示当前/下一和弦、和弦谱高亮、最易按法与共同音；可一键打开同和弦谱的 Jam（`#/jam?tonic=&mode=&bars=&style=&bpm=`，解析失败回退首个预设）。进度为**自报**“干净速度”（取最高值）与当前练习，存 localStorage `gt-trainer.harmony.v1`，读写失败可见；不碰 Dexie 的 attempts/录音。
- **乐句/进行内容**：新增 `pop` 风格（Jam groove 与 comp 复用现有类型）；Part 1 新增 6 条原创基础乐句（Blues 三度滑音/E boogie 律动、Rock 开放 E 律动/G 大五声动机、Pop C 和弦音旋律/G 分解），原有 ID 与深链接不变；进行库新增 rock-three-chord、pop-minor-start、pop-ballad-climb、mixolydian-rock。均为原创，不含任何现有乐曲内容。

验证（Windows，Node 24.24.0，Playwright Chromium，4273 端口副本配置）：

| 检查 | 结果 |
|---|---|
| `npx tsc --noEmit` | 通过 |
| `npm run test` | 37 个文件 220 项通过（新增：效果参数映射/削波曲线单调有界/反馈上限/混响脉冲确定、旧设置迁移为效果关闭、预设微调与恢复；和声拍位与循环、导音/三音目标、窗口内位置、最易按法、共同音；12 个练习每个和弦都有按法/目标音、中英文齐全、坏数据被拒；`jamFromChart` 与哈希往返；自报进度取最高值、未知 ID 丢弃、坏 JSON 报错不当成空） |
| `npm run build` | 通过（仅 alphaTab chunk 警告） |
| `npm run docs:check` | 同步 |
| E2E 移动 + 桌面 Chromium | 全量 140 项全部通过；随后修复“和弦按法图在最低按弦≥2 品时丢掉空弦”（和弦页同样受影响，改为含空弦时从 0 品开始，和声卡补“不弹的弦”提示）并新增回归，harmony+modules 24 项通过。新增 `tests/harmony.spec.ts`（A7 `x02020` 显示空弦列与 5 个音；开始前无 AudioContext；预备拍后和弦 C→G→C 循环；离页后上下文关闭且不再排音；自报 72 BPM 刷新后保留且恢复同一练习；练习→Jam 和弦/速度一致；坏深链接回退；Pop 乐句→Jam）与 `audio.spec.ts` 中效果面板（每个效果独立开关、预设微调/恢复/自定义保存、刷新保留、检测仍取干声） |
| 真实设备 | **未运行**：物理 iPhone、Intel Mac、PreSonus 真机；效果链的真实延迟（压缩器前瞻、过采样）与 iPhone CPU 占用；效果耳感与削波/啸叫；和声练习没有自动识别（自报） |

风险位置：`src/audio/amp.ts`（交叉淡入与 send 级、参数平滑）；`src/storage/audioSettings.ts`/`fx.ts` 的旧设置迁移；`src/ui/JamView.tsx` `initial()` 的和弦谱深链接解析；`src/ui/HarmonyView.tsx` 的节拍器 ref（避免 setBpm 依赖循环）。

## 0.G 上一轮：全局输入/总音量/Amp 预设/调音保留 + 我的分轨（已推送并部署）

已发布：`c2f2885d872f4f8f0bf530e20d68d55524236542` 于 2026-12-11 经用户授权（“上线 同时更新git”）自 `ab600b4` 普通快进推送到 main、yizu-degi-phase-one-fretboard、yizu-degi-phase-one-theory-modules（无强推）；CI 三分支（runs 48768567348 / 48768567441 / 48768567636）与 Deploy GitHub Pages（run 48768567351）均 success。公网 https://yiliang23333.github.io/GT_trainer/ 返回 200，index 脚本与本地构建内容一致（换行规范化后），含新分轨文案；13 个内置 mp3 与 ATTRIBUTION、third-party-notices 均 200 且大小与仓库一致；sw.js 不预缓存 `stems/`。本说明为其后的纯文档提交。真机项仍未验证（见下表）。

基线：`ab600b4`（下方 0.L 起为更早已发布内容）。依据用户试用反馈。提交：`b9b0b5b`（全局音频）至 `c2f2885`（内置分轨文案/错误处理收尾）。决策见 [ADR-0003 全局音频输入/输出](decisions/ADR-0003-global-audio-io.md)、[ADR-0004 用户导入分轨](decisions/ADR-0004-user-imported-stems.md) 与 [ADR-0005 内置 CC 分轨](decisions/ADR-0005-builtin-cc-stems.md)。

- **调音提示保留**（`src/practice/tunerHold.ts`、`TunerPanel`）：有信号实时更新；断开 350 ms 内不变（防闪烁），之后弱化显示最后一次“调高/调低”，4 秒后清空（转弦钮 + 重拨约 2–3 秒）。
- **全局输入**（`src/ui/AudioBar.tsx`、`useMicrophone.ts`、`microphone.ts`）：所有页面顶栏都有输入开关、状态点/电平、**削波提示**；用户点击才开启，切页（练习页之间）保持同一输入并用于所有音高判断；进入录音室、切后台、`pagehide`、点关闭即释放；刷新不自动开。所选设备存 `gt-trainer.audio.v1`，不可用时回退默认输入并**显示回退提示**。输入增益 → 干声检测；Amp 只在监听支路；监听默认关，像内置麦克风时开监听需**二次确认（防啸叫）**。不提供输出设备选择（不用/不伪造 setSinkId），iOS 设备列表以浏览器为准。
- **总音量**（`src/audio/output.ts`）：所有输出（节拍器、合成播放/练耳/乐句、Jam、录音回放/Looper、监听、分轨与鼓组）经每个上下文的 master 节点；默认 100% 不改原响度，可静音，持久保存，实时生效，不影响输入。
- **Amp 预设**（`src/audio/ampPresets.ts`、`AmpControls`）：Clean/Blues/Rock/Lead/Heavy 5 个原创名称；微调后显示“已修改”、可恢复、可存最多 8 个自定义预设；全局栏和录音室共用。
- **我的分轨 `#/songs`**（`src/ui/SongsView.tsx`、`src/audio/stems.ts`、`stemPlayer.ts`）：导入 ZIP（fflate）或多选文件；忽略 `__MACOSX`/`._*`/非音频；按文件名归类可改；每轨静音/独奏/音量，一键静音吉他+贝斯；同一 AudioContext 同一时刻启动（采样级同步）；A–B 循环、预备拍、BPM/拍号/起始偏移、Tap tempo；按小节编辑和弦（调内级数，复用 Jam）显示当前/下一和弦；按和弦谱生成鼓组（开关/音量）。单个混音文件时如实说明需外部分轨工具。Dexie v3 新增 `songs`/`songFiles`（存原始压缩字节），旧 attempts/录音保留；显示本机占用，删除需确认。手机解码为 22.05 kHz 单声道，超软上限提示“建议在 Mac 上使用”，超硬上限拒绝。变速推迟（见 ADR-0004）。
- **公开分轨来源清单**（`src/content/stemSources.json`）：ccMixter（Admiral Bob、brad sucks）、ccMixter 浏览页、Cambridge MT、NIN Ghosts、Karaoke Version（重录翻版，非原版母带）、Demucs（外部工具，权重主要用于研究）。只给原站链接、作者、协议与来源页写明的 BPM/调；这些外部来源的音频应用不转存/不代理下载（只有下面三套内置 CC 曲由本站按需下载）。Cambridge MT 自动访问返回 403，条款未逐条核实，界面提示到原站阅读。署名不自动套用：导入文件名集合与清单条目**完全一致**（忽略大小写/文件夹）时只提示“关联署名？”，用户确认后才显示署名/协议/原链接（回答持久保存）；部分重合不提示；用户手填来源时直接使用；否则只标“我的文件”。
- **内置 CC 练习曲**（[ADR-0005](decisions/ADR-0005-builtin-cc-stems.md)，`src/content/builtinStems.*`、`public/stems/<id>/`）：`#/songs` 顶部“内置练习曲”区块，3 首 ccMixter 上 Admiral Bob 的 CC 分轨（Slow Blues Cm 4 轨 4:41、13.5 MB，CC BY；Vocalist Sting Operation A 5 轨 3:39、13.1 MB，CC BY；Chardonnay 2007 feat. Mind Map That! 4 轨 2:41、7.7 MB，CC BY-NC），显示风格/调/BPM/时长/轨道/大小与完整署名、协议链接、“已转码/合并部分轨”与 NC 限制。点击才逐轨下载（进度、失败重试、不存半成品），Workbox 不预缓存；存进本机后离线可用，重复点击直接打开，删除需确认、可再加载；与“我导入的分轨”分开展示。默认静音吉他，保留贝斯/鼓/键盘。起点与 Slow Blues 12 小节和弦谱由分析分轨得出并标“自动估计，可编辑”；Vocalist/Chardonnay 和弦谱留空。Vocalist 来源页只写 Key of A：卡片显示“A 调（来源未注明调式）”，编辑器的大/小调仅作和弦编辑设置并有说明；Slow Blues 第 9–10 小节 Gm/G7 仍标未确认。下载前读取本机曲库失败时显示存储错误（`reportStorageError`/`storageProblem`），不留下载中状态，可重试。页头/来源区/页尾文案区分：导入文件仅本机不上传；仅三套内置 CC 曲按需下载缓存；外部来源不代下载。原计划的 brad sucks《Total Breakdown》因下载主机在开发网络不可解析而以 Admiral Bob（与前两首同作者，非 brad sucks）的 CC BY-NC 曲目 Chardonnay 2007 替代（未绕过网络限制）。切歌前先释放旧歌缓冲，React 状态不再持有 AudioBuffer（修复前切歌峰值为两首之和，约 196 MB）。
- **本轮“额外改进”（共 3 项）**：输入削波提示；设备不可用回退提示；内置麦克风监听防啸叫确认。其余想法写入 ROADMAP。

验证（Windows，Node 24.24.0，Playwright Chromium，4273 端口副本配置）：

| 检查 | 结果 |
|---|---|
| `npx tsc --noEmit` | 通过 |
| `npm run test` | 32 个文件 193 项通过（调音保留 fake timers、Amp 预设微调/恢复/自定义上限、分轨归类/忽略垃圾文件/增益独奏静音/A–B/预备拍/鼓组与和弦谱对齐/内存预算/tap tempo、来源清单 https 与字段、来源仅文件集合完全一致才匹配（2 轨/3 轨子集/超集均不匹配）、i18n 键一致） |
| `npm run build` | 通过（仅 alphaTab chunk 警告） |
| `npm run docs:check` | 同步 |
| E2E 移动 + 桌面 Chromium | 全量 120 项中 119 项通过；失败的 `[mobile-chromium] integration.spec.ts:70`（调音→听我练→Studio→返回）单独 `--repeat-each=3` 6/6 通过，判为时序偶发，未定位。新增 `tests/audio.spec.ts`（伪造两台设备：所选“PreSonus”振荡器在调音器显示 A2，切到音阶页输入仍开，刷新后不自动开、再开时请求同一设备，拔掉后回退并提示；总音量 40% 作用于 Jam master 节点、静音目标为 0、刷新后保留；Amp Rock 微调→已修改→恢复→刷新保留）与 `tests/songs.spec.ts`（合成 ZIP 沿用 ccMixter 文件名含 `__MACOSX`：归类、完全一致才提示并在确认后署名、静音吉他贝斯、独奏、刷新后保留；`bass.mp3`+`drums.mp3` 不署名不提示；点“不是”刷新后仍为“我的文件”；6 轨同一 `when` 启动、鼓 kick 与和弦谱小节对齐；A–B 与预备拍、离页关闭上下文；单文件“我的文件”与删除确认；v2→v3 迁移后旧作答与录音仍在） |
| 内置练习曲 | 单测：协议白名单（拒绝 ND）、署名字段、磁盘文件大小一致、ATTRIBUTION 内容、和弦谱合法。E2E（测试替身音频，不联网）：加载失败→重试、默认静音吉他、BPM/起点预填、署名与 NC、静音吉他+贝斯后单独恢复、播放 4 轨、离线刷新再打开不再请求、删除确认、再次加载；切歌后旧歌 AudioBuffer 在新歌解码前已被回收（CDP 强制 GC，旧实现为 4 个仍存活，失败） |
| 真实资产（Chromium 手机视口 390、`pointer: coarse` → 22.05 kHz 解码，非真 iPhone） | 连续加载三首：解码后 99.3 / 96.6 / 56.8 MB，切歌瞬时峰值同为单首（修复前 196 / 153 MB）；离线从本机重开 Slow Blues 峰值 99.3 MB；各轨同一 `when` 启动、时长一致；均无内存警告；桌面 1440 深色以 48 kHz 解码；390 中英与 1440 无横向溢出。截图 `files/screens/builtin-*` |
| 浏览器用户旅程 | 见交付消息与 `files/screens/audio-*` |
| 真实设备 | **未运行**：物理 iPhone、Intel Mac、PreSonus 真机（设备记忆/回退、增益、监听耳感与延迟）、iPhone 大分轨内存峰值、Safari OfflineAudioContext 22.05 kHz 重采样、真实 ccMixter ZIP、内置练习曲的实际耳感平衡（只做了电平测量）与 Slow Blues v 级是 Gm 还是 G7 |

风险位置：`src/ui/useMicrophone.ts`（全局输入生命周期与 generation）；`src/audio/output.ts`（各上下文 master 节点）；`src/ui/SongsView.tsx` 解码/内存预算与 `stemPlayer.ts` 循环/预备拍；`src/storage/db.ts` v3 迁移。
## 0.L 上一轮：乐句分阶段学习与随进行变化的参考乐曲（已推送并部署）

已发布：`68a4944` 于 2026-12-10 普通快进推送到 main、yizu-degi-phase-one-fretboard、yizu-degi-phase-one-theory-modules（自 e518896，无强推）；CI 三分支与 Deploy GitHub Pages（run 48550760916）均 success，公网 https://yiliang23333.github.io/GT_trainer/ 返回 200，加载的 index 脚本与本地构建内容一致（换行规范化后）。

基线：本地 `d70954c`（Jam 轮候选），先提交 `a9a4a11`，再按审阅修正速度贯通与推荐措辞（本节已合并描述）。本节为已发布 ab600b4 前的内容；当前候选见 §0。

- **根因修复**：原 `JamView` 只按来源 presetId 过滤参考乐曲；在自建/已存/乐句来源时退回全部 22 首（例如默认 Am–F–C–G 改第 1 小节为 ii 后列表变成 22 首）。现在推荐只依据经 `jamChords` 解析后的实际和弦（调号、大小调、小节、voicing），与来源无关。
- **纯匹配函数** `src/theory/progressionMatch.ts`：按级数（相对主音半音）+ 和弦性质（大/小/属七/大七/减/五度和弦等）比较，保留顺序；分档 exact（同型，可移调）、rotation（循环起点不同）、extended（重复/延长小节）、skeleton（三和弦/七和弦骨架相近）、segment（曲中某段含该进行）。`src/content/songRecommend.ts` 在此之上排序，返回三组：harmony（已核实的和弦片段匹配）、form（仅曲式证据）、inspiration；只有调式/风格证据的曲目放在分开的“同调式/风格灵感”档（key/color/style），不称为同进行。`jamSongs.json` 新增曲段级 `harmony` metadata（带来源）；未核实的曲目不编进行（例如 Imagine 只核实 C 调，只能作灵感）。
- **推荐 UI** `src/ui/SongRecommendations.tsx`：显示“根据当前和弦推荐：…”摘要，每卡说明为什么相关、对应哪段、是否需要移调或仅骨架相近；首屏只显示少量最相关卡；无高匹配时明确提示并列少量较弱建议；“浏览全部”为独立显式开关；保留来源/试听搜索链接与离线提示。
- **乐句 Part 1 / Part 2**（`src/content/phrases.json`、`src/ui/PhrasesView.tsx`、`src/ui/phrases.css`）：Part 1 原 6 条 ID、内容、深链接不变；Part 2 新增 10 条原创短乐句（五种风格各 2 条：蓝调问答/turnaround、摇滚五声动机与三音序列、爵士 ii–V–I 导音/目标音、funk 切分留白/多利亚 6 音、金属 pedal/♭2）。每课含目标、难度、先修建议（不锁课）、为什么适合这些和弦、慢练方法与原创变奏任务。不称为任何艺人原版；不模拟未支持的推弦/滑音。
- **课程流程**：每课三步“听示范 → 慢练 → 伴奏应用/变奏”；课文不写死 BPM。**当前练习速度是唯一来源**：滑块（40–200，步长 2）的值同时用于播放、「用伴奏练」`#/jam?phrase=<id>&bpm=<速度>` 和 Jam 横幅返回 `#/phrases?id=<id>&step=apply&bpm=<Jam 当前速度>`；还写入 hash 与进度存储，所以 Jam→返回→刷新都保持用户选的速度（如 56）。默认值：听示范 = 原谱速度；从听示范进入慢练时 = 建议慢练起点（原速×0.6，取 4 的倍数，下限 40）；进入伴奏应用不改速度。换步骤、换课或拖动速度都会**先停止**正在播放的示范（`synth.stop()` 立即停止已排好的全部振荡器），不会再以旧速度继续响。谱面标注保持原谱速度，并在下方说明“谱面是原谱速度 X；播放与伴奏使用当前练习速度 Y”。当前课/步骤/速度与用户自报“已练过”存 localStorage `gt-trainer.phrases.v1`（`src/storage/phraseProgress.ts`；`current.bpm` 可选，旧数据无速度时按步骤默认，越界值截到 40–200），校验、失败可见；明确不是自动掌握评分。未动 attempts、录音库、`gt-trainer.jam.v1`。
- **推荐措辞与证据（审阅修正）**：
  - 歌曲卡静态 fact/listen 只写歌曲本身的客观事实或点名某个 Jam 预设，不再写“与本预设……”。当前匹配结论只来自动态理由。内容单测禁止这类相对说法。
  - Pride and Joy / Red House 只有“十二小节布鲁斯曲式”证据（`formOnly`）。它们放入独立的「同曲式参考（未核实逐个和弦）」区，`data-tier="form"`，绝不标为 exact/rotation，也不说“相同级数顺序”。
  - 段落级的三和弦/七和弦近似显示“包含一段骨架相近的进行”，明确和弦性质或七音不同；去掉乱码分隔符。
  - 移调说明限定为“匹配片段”：shift=0 时写“匹配片段的和弦音高相同（只指这一段）”，非零时写“伴奏比这一段高/低 N 个半音”，不再断言整首或录音的调。
  - 只核实了调、未核实和声的曲目写“资料未核实它的和弦进行”，不说和弦不同。灵感区标题改为“未匹配到相同进行”。
- **已知限制**：已在 Jam 页时仅改 hash 到另一个 `#/jam?preset=…` 不会重新读取参数（`initial()` 只在挂载时运行，属原有行为），需刷新或先离开 Jam。

验证（Windows，Node 24.24.0，Playwright Chromium，4273 端口副本配置）：

| 检查 | 结果 |
|---|---|
| `npx tsc --noEmit` | 通过 |
| `npm run test` | 28 个文件 169 项通过（匹配分档/顺序/移调/性质/循环起点/未知 metadata、推荐排序与曲式参考分组、新乐句解析与总拍数/和声对应、课程进度含速度与旧数据兼容、歌曲文案不得引用“本预设”、formOnly 只用于 12 小节布鲁斯） |
| `npm run build` | 通过（仅 alphaTab chunk 警告） |
| `npm run docs:check` | 同步 |
| E2E 移动 + 桌面 Chromium | 全量 100 项通过。新增/加强：<br>改第 1 小节为 ii 后推荐跟随且不再出现 22 首（在旧 presetId 回退实现上会失败）；<br>ii–V–I 爵士片段排前，转 F 调后顺序不变；<br>乐句课程：慢练选 56 → Jam 56 → 返回 56 → 刷新 56，课、步骤、已练状态保持；<br>听示范播放中切慢练：逐个跟踪每个振荡器，切换后每个尚未结束的声源都必须收到立即 stop()（无残留可发声声源），且不再排新音；反向验证：把 synth.stop() 改成不停止时该断言失败（约 50 个残留声源）；<br>证据档措辞：蓝调为曲式参考，Dm–F–C–G 下 Let It Be 无“顺序不同”，三和弦 ii–V–I 为“骨架”且无乱码 |
| 浏览器用户旅程（4179 预览，真实点击，`files/learn_fix_journey.mjs`） | 390 zh 浅色与 1440 en 深色：<br>88 BPM 播放中切慢练，播放停止、按钮恢复“播放”；<br>选 56 后实测振荡器起音间隔 1071/1072/2143 ms（= 56 BPM）；<br>Jam 56、返回 apply/56、刷新 56，已练保持；<br>蓝调预设为曲式参考区；Dm–F–C–G 下 Let It Be 为 segment，音高说明限定片段；三和弦 Dm–G–C 为“骨架相近”；无横向溢出。<br>（上一版的 320/390 en/1440 zh 旅程见 a9a4a11。） |
| 真实设备 | **未运行**：物理 iPhone、Intel Mac、PreSonus、实际音频耳感/延迟、真吉他识别 |

风险位置：`src/theory/progressionMatch.ts` 分档阈值；`src/content/jamSongs.json` harmony metadata 准确性（宁缺毋滥）；`src/ui/PhrasesView.tsx` 用 `history.replaceState` 同步 hash 与进度保存 effect；Part 2 课文与 alphaTab 谱面/音频时序一致性（单测校验总拍数与和弦分配）。

## 0.J 上一轮：Jam 伴奏、参考乐曲与设备检查（随 68a4944 一并推送并部署）

基线：已发布的 `e518896`。用户确认声卡为 PreSonus（型号未知），并希望乐句部分有伴奏、能在 C 调和弦上做 A 小调（vi 级）Jam、不同风格的 Jam 例子、可换和弦伴奏、附实际乐曲例子与链接。当时为本地候选；已随 68a4944 经用户授权发布。下方 0.0 起为历史记录。

- **Jam 伴奏 `#/jam`**（导航“录音”组；`src/ui/JamView.tsx`、`src/audio/jamPlayer.ts`、`src/audio/jamPattern.ts`、`src/theory/jam.ts`、`src/content/jam.json`）：Web Audio 合成鼓/贝斯/和弦，无采样/录音素材。7 个原创预设：C 大调 vi–IV–I–V 上 A 小调五声 Jam、A 布鲁斯 shuffle（12 小节）、A 小调摇滚（i–♭VII–♭VI–V）、E 多利亚放克 vamp、C 爵士 ii–V–I 摇摆、E 弗里几亚金属奔马（I5–♭II5）、D 多利亚 vamp。可改调（移位）、大/小调、速度、各声部音量/静音、comping（扫弦/分解/力和弦/pad）、voicing（三和弦/七和弦/按原样）；有预备拍、循环不断；逐小节显示当前和弦、和弦音、可用音阶，并在指板高亮。不自动播放、不开麦。
- **自建进行**：每小节从调内级数（复用 `theory/keys`）选择，可增删小节；存本机 localStorage `gt-trainer.jam.v1`（`src/storage/jamLibrary.ts`，逐项校验、上限 50、失败可见），删除需二次确认；未改 Dexie 版本，v2 迁移不受影响。
- **乐句↔Jam**：乐句卡新增「用伴奏练这个乐句」（`#/jam?phrase=<id>`），带入该乐句的调、音阶与速度；Jam 页横幅可回到同一乐句（`#/phrases?id=<id>`）。Nav 的 hash 解析支持 `?query`，旧深链接不变。
- **参考乐曲卡**（`src/content/jamSongs.json`，22 首，每个预设 3–4 首）：只存曲名/艺人/风格/通用和声描述/对应预设/原创跟练建议与 provenance 来源 URL；外链只用 Wikipedia/Hooktheory 来源页与 YouTube/Spotify/Apple Music **搜索**链接（不猜视频 ID），`target=_blank rel="noopener noreferrer"`，并提示离线不可用。无谱、无歌词、无录音、无独奏音符。金属预设的 3 首金属曲（Megadeth、Metallica、Iron Maiden）只引用 Wikipedia「弗里几亚调式」条目带引用的举例，不写具体调号/调弦，标注“不同版本可能不同，请用耳朵确认”；Misirlou 明确标为冲浪摇滚。
- **录下我的演奏**（Jam 内可选）：复用录音室的同一 AudioContext 与输入，录音时关闭 Amp；伴奏走 `backingGain → destination`，不进入录音，所以录到的是吉他干声，完成后自动存入录音库。不做伴奏+吉他混音导出（后续）。离开 Jam/切后台/卸载会停止伴奏并释放输入；未保存音频离开前需确认（与录音室同一 `studioGuard`）。
- **设备检查**（录音室开启输入后，`src/ui/DeviceCheck.tsx`、`src/audio/deviceCheck.ts`）：设备名、声道数、采样率、浏览器报告的基础/输出/输入延迟估计（不是实测）、回声消除/降噪/自动增益是否已关、左右声道电平；双声道只有一侧有信号时提示并可一键选该声道（复用 `setChannel`）；硬件提示（直通监听与 App 监听二选一、系统输出设为声卡、iPhone 需免驱接口与转接/供电）；「复制诊断信息」不含设备 ID 和设备名（报告统一写 “Audio input” 与声道数）；界面显示的设备名中的所有格人名替换为 `[name]`。真机步骤与记录模板：[HARDWARE_TEST_PRESONUS](HARDWARE_TEST_PRESONUS.md)。

参考乐曲来源核实（均于本轮打开确认，返回 200）：Let It Be、Imagine、Hallelujah（Hooktheory，C 大调）；Pride and Joy（Wikipedia，E 调 Texas shuffle 12 小节）、The Thrill Is Gone（Wikipedia，B 小调慢 12 小节）、Red House（Wikipedia，12 小节布鲁斯）；Runaway、Walk, Don't Run（Wikipedia Andalusian cadence）、Sultans of Swing（Wikipedia，D 小调 Dm–C–B♭–A）；Chameleon（Wikipedia，B♭ 多利亚 i–IV）、Oye Como Va（Hooktheory，A 多利亚）、Another Brick in the Wall（Wikipedia，多利亚）；Autumn Leaves（Wikipedia，ii–V–I）、Tune Up（Wikipedia，四组 ii–V–I）、Satin Doll（Wikipedia，以 ii–V 开头）；Misirlou（Wikipedia，双和声音阶）；Symphony of Destruction（Megadeth）、Wherever I May Roam（Metallica）、Remember Tomorrow（Iron Maiden）——均只依据 Wikipedia「Phrygian mode」条目 Rock and Metal 段带引用的举例（另附各曲/专辑页核对年份），卡片只写“被列为弗里几亚例子”，不写具体调号/调弦，未听录音核对；So What（Wikipedia，D/E♭ 多利亚）、Eleanor Rigby（Wikipedia，E 小调 Em–C、多利亚色彩）、Maiden Voyage（Wikipedia 曲目页：开头 vamp 为 D 多利亚挂留和弦，另有来源称混合利底亚，故带版本提示；并见「Dorian mode」条目）。来源不足而删除：No Woman No Cry、Hide Away、Born Under a Bad Sign、Evil Ways、Hit the Road Jack、Stray Cat Strut、Moondance、Scarborough Fair、Impressions。卡片注明“不同版本和调弦可能不同——请用耳朵确认调”。

本轮验证（Windows，Node 24.24.0，Playwright Chromium，4273 端口副本配置）：

| 检查 | 结果 |
|---|---|
| `npx tsc --noEmit` | 通过 |
| `npm run test` | 26 个文件 149 项通过（新增 jam 理论/节奏型/播放器调度（假时钟、先 start 后 stop）、jamLibrary、deviceCheck、内容校验：https 白名单主机、无空字段、预设引用的进行/音阶存在、zh/en 键一致） |
| `npm run build` | 通过（仅 alphaTab >500 kB chunk 警告） |
| `npm run docs:check` | 同步（149 个文件，无 TODO） |
| E2E 移动 + 桌面 Chromium | 90 项全部通过；新增 `tests/jam.spec.ts` 7 项×2：开始前不发声、播放中换预设不叠音、停止；播放中离开 Jam 关闭 AudioContext 且停止排程；乐句→Jam→返回同一乐句；自建进行保存、刷新仍在、删除先取消再确认；参考乐曲链接属性与主机白名单；设备检查（伪造立体声、仅左声道有信号→提示→选左声道）；边听伴奏边录伪造输入→已保存→录音室库中可见 |
| 真实设备 | **未运行**：物理 iPhone、Intel MacBook、PreSonus 声卡、伴奏实际耳感与延迟、真吉他录音。音频 E2E 均为伪造振荡器输入 |

风险位置：`src/audio/jamPlayer.ts` 前瞻调度与 stop（声源集合、interval）；`src/ui/useStudio.ts` 的 `onRelease` 监听与 `engine` 暴露；`src/audio/studio.ts` 左右声道分析器（`channelMeters`）与 `backingGain`；`src/ui/Nav.tsx` 的 `?query` 解析与 AUDIO_VIEWS 守卫；`src/ui/JamView.tsx` 录音时切换 Amp 状态。
## 0.0 上一轮：今日首页、本机录音库与偏好（已推送并部署）

基线：`564190be19e9ddfb9f587a08e51c1fd49e5ce753`。经两轮独立审阅修复（浏览器后退保护未保存循环、离开录音室后迟到的库内回放不发声、开关输入不取消库内回放）后，代码提交 `18c765244522319e18c873cac657f0504d6b79a5` 以普通快进（未强推）同步到 `main`、`yizu-degi-phase-one-fretboard`（部署分支）与 `yizu-degi-phase-one-theory-modules`。GitHub Actions：CI 48348952346（main）、48348939695（部署分支）、48348929769（开发分支）与 Deploy GitHub Pages 48348939327 均 success；线上 https://yiliang23333.github.io/GT_trainer/ 返回 200，bundle 内容与本地构建一致（含今日路由），README 的 Web App 链接仍在。随后仅文档提交（本说明）同样快进同步三分支。真机 iPhone、Intel Mac、声卡仍未验收。此节为历史记录（其中“录音只在内存/关闭即丢失”“空 hash 打开指板”已被本节取代）。

- **导航变化**：空 hash（`/GT_trainer/`）现在打开「今日 / Today」；指板找音改为 `#/fretboard`（导航“找音”）。其余深链接 `#/scales`、`#/chords`、`#/keys`、`#/ear`、`#/phrases`、`#/studio`、返回键与离线壳不变；未知 hash 也回到今日。
- **今日首页与短练**（`src/practice/goals.ts`、`src/ui/TodayView.tsx`、`src/ui/GoalBar.tsx`）：一个主操作「开始 10 题指板短练」，另有薄弱音复练（10 题）、听我练一遍音阶（1 遍）、练耳 5 题，以及调音/自由练习/录音室/统计快捷入口与最近完成列表。开始短练会真的进入对应模块并应用设置（指板短练保留当前可用题型/范围，否则回到全范围混合），进度条显示 n / 目标，可「结束短练」，完成后显示分数、平均反应、错音与保存状态，提供回到今日/再练一组。完成记录按目标 id 写入 Dexie `practiceLog`，同一组只记一次（切语言、离开再回来、重试都不重复）；刷新会放弃未完成的短练，但已作答的题仍计入统计。今日汇总只统计今天真实作答与完成组数，不计挂机时间。
- **薄弱音**：只用最近 60 道指板题（排除音阶步骤和和弦），至少 10 道才给结论；错误率 ≥50% 且在当前可练范围内可达的音最多取 3 个，作为焦点音（`Session.focus`）出题；数据不足或没有明显弱项时如实说明，不假装个性化。
- **本机录音库**（Dexie v2：`recordings` 元数据 + `recordingAudio` WAV 分表，`src/storage/db.ts`、`src/ui/RecordingLibrary.tsx`、`src/ui/useStudio.ts`）：录完的非静音录音自动保存（静音录音需手动「保存到录音库」）；循环只在点击「保存到录音库」时保存**当前混音快照**（不是可继续编辑的分层工程）。只有写入事务完成后才显示「已保存」；失败显示原因（空间不足/存储不可用/写入出错）与重试，当前音频仍可回放与导出 WAV。未保存的录音被新录音替换、丢弃，或未保存的循环被清除前需二次确认；在录音室有未保存/正在录的音频时，应用内切换模块和浏览器后退/前进（hash 变化）都会先 `confirm`；取消后退会把地址恢复为 `#/studio` 并保留循环（会覆盖前进历史）。关页、刷新与 iOS 回收页面无法阻止，所以录音采用自动保存。库内播放在点击时取得释放代次令牌（仅在录音室释放/卸载时递增，与开关输入的请求代次分开），异步加载完成时若录音室已离开/释放则不再创建 AudioContext 或发声；期间仅开关输入仍会正常播放。录音库显示名称/类型/时长、由真实样本计算的 48 点波形，支持逐条加载播放（不整库解码）、导出 WAV、改名、确认删除；可显示 `navigator.storage.estimate` 用量。不自动清理旧录音。恢复页面不会自动开麦、监听或播放。
- **数据迁移**：Dexie v1→v2 只新增表，旧 `attempts` 原样保留（E2E 用原始 IndexedDB v1 数据验证）。「清除统计」只清练习记录与短练日志，不删录音。
- **偏好**（`src/storage/prefs.ts`，localStorage `gt-trainer.prefs.v1`）：语言、指板作答方式（听/点）、题型、范围、严格八度，逐项校验，无效值回默认；**不保存**麦克风/监听/Studio 输入状态。写入失败（如隐私模式）显示提示但仍可练习。存储写入失败（统计/日志/录音）统一通过 `STORAGE_ERROR_EVENT` 显示横幅，不再只写 console。
- **说明文案**：页脚与录音室提示改为“完成的录音自动存入本机录音库；只在本机、不上传；浏览器清理网站数据可能删除，重要内容请导出 WAV”。

本轮验证（Windows，Node 24.24.0，Playwright Chromium，本机 4273 端口副本配置）：

| 检查 | 结果 |
|---|---|
| `npm run test` | 20 个文件 115 项通过（新增 goals、prefs、焦点出题、decodeWav/waveformPeaks） |
| `npm run build` | 通过（仅 alphaTab >500 kB chunk 警告） |
| `npm run docs:check` | 同步（见 FILE_INDEX 文件数） |
| E2E 移动（iPhone 13 视口）+ 桌面 Chromium | 76 项全部通过。第二轮审阅新增 1 项：库内读取挂起时关闭再重开输入（模块仍在），放行后回放正常开始（修复前失败）。审阅修复新增 2 项回归（`tests/studio.spec.ts`）：有未保存循环时浏览器 Back 先确认，取消后仍在 `#/studio` 且循环可停止/再播放、输入仍开，确认后到 `#/ear` 并释放输入；库内播放在读取被真实 IndexedDB 读写事务挂起时切走模块，放行后 AudioContext 数与 source.start 数不变，回到录音室正常播放仍可用。两项在修复前代码上均失败。新增 `tests/today.spec.ts`（空 hash→今日、旧深链接/返回；10 题短练含中途回今日再继续→结果→切语言/刷新后最近完成仍只 1 条；偏好跨刷新且不调用 getUserMedia；原始 v1 IndexedDB 数据升级后统计与薄弱音复练 F#）与 `tests/studio.spec.ts` 新增 2 项（录完自动保存→切模块→刷新→库中播放/停止→改名→导出非零 WAV→删除取消/确认；`recordingAudio` 写入抛 QuotaExceededError 时显示错误而非已保存、导出仍可用、替换需确认、恢复后重试成功），循环离开时取消确认保持播放、确认后释放输入。Windows Playwright WebKit（非实体 iPhone）today/studio：4 通过；8 项录音室用例失败，页面均显示「这个浏览器不支持音频输入」（该 WebKit 构建没有 getUserMedia） |
| 视觉 | 320/390/768/1440、浅/深色、中/英：页面级横向溢出 0；截图在会话目录 `files\screens\r2-*.png`，未入库 |
| 真实设备 | **未运行**：物理 iPhone Safari（含 IndexedDB 配额/回收、主屏幕 PWA 存储隔离）、Intel Mac、真实声卡。音频 E2E 均为伪造振荡器输入 |

风险/限制：iOS 可能在存储压力或长期未用时清除网站数据（已在界面提示导出）；主屏幕 PWA 与 Safari 标签页的存储可能互相独立；录音以 16 位单声道 WAV 存储，3 分钟约 17 MB；`beforeunload` 提示在 iOS 不可靠，未依赖它保存。
## 0.1 上一轮：统一 UI 工作台 + 发布（已推送并部署）

**后续同步（README 链接）**：README 顶部加入 Web App 链接与 iPhone「添加到主屏幕」说明，状态段更新为 Phase 1–3 最小可用。该提交普通快进推送到两个功能分支，并把 `main` 从 Phase 0（8e0a446）**快进**到同一提交，`main` 现已与部署分支同步（GitHub 首页 README 显示链接）。部署仍只由 `yizu-degi-phase-one-fretboard` 触发，pages.yml 未改；无强推、无 PR。

本轮把 Phase 1–3 整合版（Studio、FILE_INDEX 工具、Phase 2 听我练）做了一次完整的视觉与布局整理，并发布：

- **发布状态**：本轮提交以普通快进方式推送到个人仓库 `yiliang23333/GT_trainer` 的两个分支——开发分支 `yizu-degi-phase-one-theory-modules` 与部署分支 `yizu-degi-phase-one-fretboard`（Pages 工作流从后者部署到 <https://yiliang23333.github.io/GT_trainer/>）。无强推，未改仓库设置，未开 PR；UI 这一轮当时未改 main，main 已在随后的 README 同步中快进到最新（见上一段）。确切 SHA、CI/Pages 运行结果见交付消息（本文件不写自身提交 SHA）。
- **另一设备接力**：`git fetch origin` → `git checkout yizu-degi-phase-one-fretboard`（与开发分支同一提交，以部署分支为准）→ `npm ci`。
- **设计令牌与主题**：`src/ui/styles.css` 的 `:root` 定义颜色（暖白底、墨绿品牌色、金色强调、木纹指板）、阴影、圆角与字体；`prefers-color-scheme: dark` 切换为深炭色主题。`practice.css`、`modules.css`、`studio.css`、`playalong.css` 的硬编码颜色全部改为变量；alphaTab 谱面保留白底以保证可读。统一 `.primary`（主操作）、`.secondary`（次操作）、`.link`、`.panel`、`.badge`、`.callout`；可点控件至少 44px；`:focus-visible` 描边；`prefers-reduced-motion` 关闭脉冲/过渡。
- **壳与导航**：`App.tsx` 改为 `.shell` → `.sidebar`（品牌 + 语言 + 导航）+ `main`。`Nav.tsx` 按「练习：指板、练耳 / 学习：音阶、和弦、调内、乐句 / 录音：录音室」分组（`role="group"`，组标题可读屏）；手机为 7 列图标 + 短名网格，320px 也无横向滚动；≥1024px 为左侧固定分组竖栏。hash 深链接、返回键、`aria-current` 与按钮可访问名称（全名）不变。新增 `src/ui/Icon.tsx`（轻量描边 SVG，aria-hidden），替换表情图标。
- **练习视图**：目标音卡片居中放大（`.question`），调音器指针/音名放大；听我练与统计入口为带图标的次操作按钮（testid 不变）。
- **Studio**：隐私说明为带锁图标的提示框；输入/音色/监听三块为 `.studio-grid` 面板，录音与循环为 `.transport` 面板；面板 `data-state`（on/playing/live）以边框、圆点和文字共同表示状态（录音中脉冲，减少动效时静止）。耳机警示、主动开麦与内存录音/导出提示保持可见；按钮文字与 testid 不变。

本轮验证（Windows，Node 24.24.0，Playwright Chromium）：

| 检查 | 结果 |
|---|---|
| `npm run test` | 18 个文件 104 项通过 |
| `npm run build` | 通过（仅 alphaTab >500 kB chunk 警告） |
| `npm run docs:check` | 同步（118 个文件） |
| E2E（移动 iPhone 13 + 桌面 Chromium，本机 4273 端口副本配置） | 58 项全部通过；新增「分组导航列出全部模块、深链接与返回、320px 不溢出、切换语言保持当前页」×2；原有调音 → 听我练 → Studio 录音/循环 → 返回的设备释放/统计集成测试通过 |
| 视觉检查 | 浅色/深色，320/390px 手机、768px 平板、1440px 桌面：页面级 `scrollWidth - clientWidth = 0`；宽指板/谱面只在自身容器滚动 |
| 截图 | 会话目录 `files\screens\before-*.png` / `after-*.png`（同视口、同状态对照），未入库 |
| 真实设备 | **未运行**：真 iPhone Safari、Intel Mac、真实声卡。所有音频 E2E 均为伪造/合成输入，不是真机音频验收 |

## 0.2 更早：Studio、索引工具与 Phase 2 集成（已发布）

基线：`origin/yizu-degi-phase-one-fretboard` = `2ad8d0780cd052519ecdc9a29848ffba0deb9df3`（已部署版本）。本轮在会话分支上做本地提交，作为网页集成候选，**不替换已上线版本**；未改 main、Pages 工作流或远端设置。

- **Studio（`#/studio`，顶部导航“录音室 / Studio”）**——`src/audio/studio.ts`、`src/audio/studioDsp.ts`、`src/ui/useStudio.ts`、`src/ui/StudioView.tsx`、`src/i18n/studio.{zh,en}.json`：
  - 输入：用户点击“开启输入”后才 `getUserMedia`（无回声消除/降噪/AGC，`channelCount ideal 2`）；可选输入设备（有权限后列出）与声道（混合/第 1/第 2 声道），输入增益，峰值电平表（role=meter、dBFS 文字、削波文字提示），浏览器报告的估计延迟。
  - Amp/Drive：高通 → Drive 增益 → tanh 波形整形（4x 过采样）→ 低通 Tone → Level；按钮旁通（aria-pressed + 文字“效果：旁通（干声）”）。自写，无外部模型/采样资源。
  - 监听：默认关闭，显式开启，常驻耳机/啸叫警示；监听音量。
  - 录音：效果后单声道，AudioWorklet（内联 Blob 模块）按帧号采集；最长 3 分钟；停止后显示时长/峰值/平均电平/采样率；回放/停止、回放音量、导出 16 位 WAV（`gt-take-<时间>.wav`）、删除。几乎无声/无数据/到上限有明确提示，不假装录成。
  - Looper：录第一遍 → “闭合循环”后立即无缝循环；叠录（每次一层，按估计延迟对齐，结束后重混并在同一相位继续）；停止/播放、撤销上一层、清除、导出循环 WAV、循环音量。
  - 隐私与生命周期：全部本机处理，不上传、不持久化（关闭页面即丢失）。页面隐藏/`pagehide`/切模块时先保存正在录的内容，再停止所有声音、停止音轨并关闭 AudioContext，监听复位为关闭，并提示“已释放”。
  - 与练习判分隔离：独立 AudioContext/输入，不改 App.tsx 的练习麦克风、调音器、节拍器；指板页判分仍只用其干声。
  - 不支持时提示：非 HTTPS/localhost、无 getUserMedia/AudioContext、无 AudioWorklet、拒绝权限、无设备、占用、断开。
- **FILE_INDEX 工具与 CI**：`scripts/file-index.mjs`；`npm run docs:index` 按 `git ls-files --cached --others --exclude-standard` 重写文件表与文件数（保留说明，新文件追加 TODO）；`npm run docs:check` 在缺失/多余/TODO/文件数不符时退出 1。`.github/workflows/ci.yml` 在任意 push/PR 运行 docs:check、test、build（不部署）。本机临时 Playwright 配置须加入 `.git/info/exclude`，否则会被算作新文件。

本轮验证（Windows，Node 24.24.0，Playwright Chromium）：

| 检查 | 结果 |
|---|---|
| `npm run test` | 17 个文件 83 项通过（新增 studioDsp 6 项：电平/dB、Drive/Tone 映射、WAV 头与夹取、循环相位与叠录回绕/混音；file-index 2 项） |
| `npm run build` | 通过（仅 alphaTab >500 kB chunk 警告） |
| `npm run docs:check` | `FILE_INDEX: in sync (109 files)`；改动前先检出 12 个未列文件，证明检查有效 |
| E2E（移动+桌面 Chromium，本机 4273 端口副本配置） | 46 项全部通过，其中 `tests/studio.spec.ts` 4 项 ×2：伪造 220 Hz 振荡器输入 → 监听默认关、电平 > −30 dBFS；录 1.2 s → 时长 > 0.8 s、峰值 > −30 dBFS、回放状态、下载文件为 RIFF/WAVE 且样本非零；Amp 开/旁通两段录音平均电平差 > 1 dB；循环录→闭合（播放中、1 层）→叠录→2 层→音量 30%→停止→撤销→播放→导出链接；切到练耳后音轨 ended；模拟页面隐藏后提示释放、音轨 ended、监听复位 |
| 移动截图 | 390 px（iPhone 13 视口）`s-01-studio-off.png`、`s-02-studio-take-loop.png`，保存在会话目录，未入库 |
| 真实设备 | **未运行**：真 iPhone Safari、Intel Mac、真实声卡（多声道选择、增益、往返延迟、叠录对齐）、iOS 上 WAV 下载/分享行为、长时间录音内存 |

已知限制：叠录对齐只用浏览器报告的延迟估计，需在真实声卡上校准；扬声器外放时叠录会把循环再录进去（界面已提示戴耳机）；浏览器监听有可感知延迟；导出为单声道 16 位。

Phase 2 集成（本轮已完成，本地）：在本分支合并 `31a25ea`（Phase 2 最小「听我练」，基于 2ad8d07；入口：指板页「听我练：音阶/和弦」）。双方功能全部保留，源码无冲突，仅文档冲突已手工合并。合并时的修正：

- `31a25ea` 本身 `npm run build` 会失败：`tests/playalong.spec.ts` 与 `tests/listening.spec.ts` 用不同类型声明了同一个全局 `window.fakeMic`（tsconfig 包含 tests）。已把听我练测试中的伪造麦克风改名为 `window.pluckMic`，测试逻辑不变。
- 页脚说明改为随模块切换：指板页保持原来的「监听模式只在本机分析干声，不录音、不上传」；Studio 页说明“只在点击开启输入后使用设备，录音/循环由用户手动开始，只在本机内存，不上传，关闭即丢失”；其他理论页说明只播放合成音、不用麦克风（`footer` / `footerStudio` / `footerTheory`，`data-testid="footer-note"`）。
- 新增 `tests/integration.spec.ts`：同一页面依次调音 → 听我练弹完小调五声 11 个音 → 切到 Studio（练习麦克风音轨已 ended）→ 开启输入、录一段、录循环并闭合 → 回指板（Studio 音轨 ended、其 AudioContext 全部 closed，即循环声音已停）→ 听我练页仍在但不自动开麦 → 统计中仍有「音阶 · 11」→ 可重新开启练习麦克风。
- 已知行为：从其他模块回到指板时，若之前打开了听我练，会回到听我练页（App 保留 `showPlay`），但其本轮进度会重置；未改。

集成验证：`npm run test` 18 个文件 104 项通过；`npm run build` 通过（仅 chunk 警告）；`npm run docs:check` 同步（117 个文件）；E2E 56 项全部通过（移动 + 桌面 Chromium，含 integration 1×2、playalong 4×2、studio 4×2）。全部 E2E 使用伪造/合成输入，**不是真机音频验收**；听我练的和弦只支持指定 11 个开放和弦，节奏未做设备延迟校准，界面保留实验性/估算提示。

## 1. 已部署版本的功能说明 / Deployed Features（564190b；本轮变化见第 0 节）

**Phase 1 主体已实现并合并到同一部署分支：** 指板找音（“听弹奏”监听、调音器、节拍器、跟拍、题型/范围、本地统计）与理论模块（音阶与指型、和弦构建、调内和弦与进行、练耳、原创风格乐句），通过顶部导航切换。整个 Phase 1 尚未完成（索引工具/CI、真机验收）。 远程 main 原为 Phase 0（`8e0a446a50fa55dfad5defea4f3cf42acb280904`），现已快进到与部署分支相同的最新提交。分支 `yizu-degi-phase-one-fretboard` 已推送，并部署到 <https://yiliang23333.github.io/GT_trainer/>。

已做：

- **指板找音（第一步，提交 779f929）**
  - 技术栈：React、strict TypeScript、Vite。
  - 指板：标准调弦 EADGBE，1–6 弦，0–12 品（含空弦）。音名统一用升号拼写。
  - 支持 zh/en 切换、键盘操作和非颜色反馈。
  - PWA 使用 `/GT_trainer/` 子路径，有 manifest、原创图标和离线壳。
- **监听模式（本轮，默认作答方式）**
  - 流程：先调音，再听弹奏判对错，判定后自动下一题。
  - 点击模式保留，作为无麦克风时的备用。顶部开关可在“听弹奏（麦克风）”和“点击指板（无需麦克风）”之间切换。
  - **调音器**：
    - 用户点击后才申请麦克风，并在同一手势内创建并 resume AudioContext（iOS 要求）。
    - `getUserMedia` 关闭 echoCancellation、noiseSuppression、autoGainControl，单声道。
    - 显示检测到的音名和八度、最近的标准空弦、音分偏差（指针加文字）和调弦方向。
    - 偏差在 ±5 音分内并连续约 0.25 s，该弦标记为“✓ 已调准”。
  - **单音识别**：
    - 使用 pitchy 4.1.0（MIT，McLeod 算法），分析窗口 4096 点。AnalyserNode 加 requestAnimationFrame 在主线程分析。麦克风不接扬声器，也不录音。
    - 噪声门为 RMS 0.005，最小 clarity 为 0.9。
    - 同一音连续稳定 150 ms（中位数偏离 40 音分以内）才判定。每个音只判一次；需要静音或重新拨弦（电平跃升）才能再次判定，以避免拨弦瞬态、泛音和余音被误判。
  - **判定**：
    - 默认只看音名（pitch class），不限八度。
    - 勾选“严格八度”后，要求题目给出的具体音高；八度错单独提示。
    - “在第 N 弦弹 X”类题目只能凭音高判定，界面会说明无法确认实际用的是哪根弦。点击模式会检查弦号。
    - 每次判定记录观测音、音分、clarity 和时长，在本页内存中保留最近 8 条，不持久化。
  - **状态区分**：
    - “没声音、不清楚、仍是上一个音、正在识别”只显示提示，不计分。约 6 s 无声时提示检查麦克风。
    - 权限被拒、无设备、被占用、浏览器不支持、设备断开、切后台已释放，分别有不同的文案（role=alert）。这些状态都不算答错。
  - **生命周期**：页面隐藏或 pagehide 时停止所有音轨并关闭 AudioContext，重新开启需要用户再点一次。选择点击模式时也会关闭麦克风。

- **节拍器、跟拍练习、更多题型与本地统计（最新一轮，参考 Guitar Cue: Note Trainer 的公开描述，只做网页能实现的部分）**
  - **节拍器**（`src/audio/metronome.ts` 纯调度 + `src/ui/useMetronome.ts`）：
    - Web Audio look-ahead 预排程：每 25 ms 检查一次，提前 100 ms 排定点击音，不用 setInterval 直接发声。
    - BPM 30–240，有 ± 按钮、滑块和点按测速；拍号 2/4、3/4、4/4、6/8；首拍重音；音量可调。
    - 大号视觉拍点会闪烁，并显示拍号点，用于代替 Apple Watch 触觉。
    - 页面切后台或锁屏时会停止并显示提示。
  - **跟拍练习**（`src/practice/drill.ts` + `src/ui/useDrill.ts`）：
    - 节拍器开启时，每 N 拍出一题；需要在 M 拍内答对，否则记为“超时/未完成”。
    - 显示反应时间，以及“上一题”的结果。
    - 不开跟拍时，保持原有的自由模式。
  - **点击音屏蔽**：
    - 每个拍点前 15 ms 到拍点后 170 ms 内，音频帧不进入识别（`DEFAULT_MASK`）。
    - 点击音频率为 2400、2000、1650 Hz，高于识别上限 1400 Hz。
    - 有单测和 E2E 覆盖（“节拍器响时仍能判定”）。
  - **题型和范围**（练习设置）：
    - 题型：混合、任意位置、指定弦、六弦逐根。六弦逐根时，同一个音要按 6→1 弦依次弹出，    用期望 MIDI 判定，以区分弦位。六弦逐根始终覆盖全部 6 根弦：若所选弦/品位没有同一个音落在全部 6 根弦上（例如只选 5 根弦，或 0–5、5–9、9–12 这类窄品位），设置会被拒绝并提示，原设置保留，不会悄悄减少弦数（`sweepNotes` / `canPractice`）。
    - 范围：可选弦；品位预设 0–12、0–5、5–9、9–12，或自定义从/到；可选只练自然音或含升降。
    - 板面上范围外的位置会变暗。范围为空时会提示。
  - **本地统计**（`src/storage/db.ts`，使用 Dexie 4.4.7 / IndexedDB；`src/practice/stats.ts`；`src/ui/StatsPanel.tsx`）：
    - 每轮练习记录正确率、平均反应时间、最慢的音和最常错的音。
    - 统计页可清除数据，中英双语。
    - 数据只存在本机，不上传。
  - **手机体验**：
    - 触控目标 ≥ 44 px，适合竖屏单手操作。
    - 判分反馈有颜色、✓/✗ 文字和动画（pop、shake），并有可选提示音。
    - 支持 `prefers-reduced-motion`。
    - 深色模式（`prefers-color-scheme: dark`）已用截图验证可读。
    - 调音器每 50 ms 刷新界面，指针带缓动，读数保留 350 ms，避免闪烁。
  - 新样式都在 `src/ui/practice.css`，在 `main.tsx` 中于 styles.css 之后导入（深色覆盖依赖这个顺序）。新文案在 `src/i18n/practice.{zh,en}.json`，合并进默认 namespace。
  - **不做**：
    - Apple Watch：Web 无法实现。
    - 震动：iOS Safari 不支持 Vibration API。
    - 账号。

- **理论模块（来自分支 `yizu-degi-phase-one-theory-modules`，合并进本分支）**
  - 顶部导航（`src/ui/Nav.tsx`，hash 路由 `#/scales`、`#/chords`、`#/keys`、`#/ear`、`#/phrases`；默认 `#/` 为指板找音），兼容 `/GT_trainer/` 与离线。
  - **音阶与指型**：13 个根音 × 14 种音阶，音名/级数显示；CAGED 五种与 3NPS 七种指型高亮；Blues/Rock/Jazz/Funk/Metal 推荐音阶；把位找音测验。
  - **和弦构建**：音程计算；三和弦、七和弦、9/maj9/m9/11/13；组成音与 R/3/5/7；根音在 6/5/4 弦的自动按法；名→音、音→名测验。
  - **调内和弦与进行**：大/小调 I–vii° 三/七和弦与可用音阶；6 条常见进行（I–V–vi–IV、I–vi–IV–V、ii–V–I、12 小节布鲁斯、i–bVII–bVI–V、i7–IV7），可移调、调速，Web Audio 合成播放并以 ▶/粗边框高亮当前小节。
  - **练耳**：音程（m2–P8）、9 种和弦性质、≤4 小节进行；播放/重播、首答计分、连对、解释、对比播放。
  - **原创风格乐句**：6 条原创短乐句（`src/content/phrases.json`），alphaTab 1.9.0 懒加载只显示六线谱（不用其播放器/worker），失败时显示纯文本 Tab；合成器播放并高亮当前音。
  - 理论用 tonal 6.19.1（纯函数，`src/theory`）；内容 JSON 在 `src/content` 加载时校验（见 CONTENT_GUIDE）；文案在 `src/i18n/*.modules.json`。
- **音频上下文协调（合并时新增）**
  - 三个独立 AudioContext，均在用户点击内创建/resume：节拍器（`useMetronome`）、麦克风（每次开启新建、停止即 close）、模块播放合成器（`src/audio/synth.ts` 单例）。不共享，避免麦克风开启时 iOS 把输出路由/音量改变影响模块播放，也避免单一上下文的生命周期互相牵连。
  - 麦克风、节拍器、跟拍只在指板页使用；切到其他模块时 App 释放麦克风（音轨 ended）并停止节拍器（E2E 覆盖），因此合成器播放时不会同时录音。模块播放在页面隐藏/pagehide 或离开模块时停止。
  - 节拍器提示音与视觉拍点即为 Apple Watch/震动的网页替代（iOS Safari 无 Vibration API）。

- **Phase 2 最小「听我练」（本地提交，待整合会话合并发行）**
  - 入口：指板找音页（`#/`）设置区下方的「🎸 听我练：音阶/和弦」按钮（`open-play`），不改全局导航；面板内可「去调音」返回调音器，「返回」回到找音。
  - **音阶逐音**（`src/practice/playalong.ts`）：根音 C D E F G A B B♭ E♭ × 大调、自然小调、大/小调五声、布鲁斯；从 E2 起最低根音上行一个八度再下行（如 A 小调五声 11 个音）。每步显示目标音与一个可弹位置；弹对推进，弹错显示听到的音并停在本步（记一次错），低置信/噪声只提示不判。可选严格八度。完成后显示一次弹对数/弹错次数并可再来一遍。
  - **节奏判断（估算）**：勾选「跟节拍器判断节奏」且节拍器开启时，用拨弦起音（`src/audio/onset.ts`：900 Hz 低通 + 能量比 3 + 持续检查，排除节拍器高频点击）而不是 150 ms 音高稳定时刻，与最近拍点比较；容差 clamp(拍长×12%, 40, 80) ms，显示「在拍/偏早 −N/偏晚 +N ms」。**未做输入/输出延迟校准**，界面标明“估算”。
  - **扫弦和弦**（`src/audio/chroma.ts` FFT 色度 + 模板余弦）：明确集合 C D E G A Am Dm Em A7 D7 E7（均开放按法；七和弦仅这三个，合成多谐波单测可区分其三和弦）。起音后跳过 120 ms，取 500 ms 窗口平均色度；最高分 < 0.82 或与次高差 < 0.03 判「不确定」不计分；帧数不足判「太短」。弹对自动换下一个和弦，弹错说出听起来像哪个和弦。
  - 统计：每步/每个和弦写入现有 Dexie 统计（`questionType` 为 `scale`/`chord`，可选 timing/offsetMs）；统计页新增节奏早/在/晚汇总及模式标签。
  - 保留：无声提示、权限拒绝/设备断开提示、切页/切后台释放麦克风、点击模式备用（无麦克风时面板提示改用点击指板）。
  - 合并风险文件：`src/ui/App.tsx`（`showPlay` 状态、`practice-links` 包装统计链接与新按钮、面板显示时隐藏模式开关）、`src/ui/useMicrophone.ts`（监听回调改为 `(frame, samples, sampleRate)`，samples 为共享缓冲不可保存）、`src/practice/stats.ts`/`StatsPanel.tsx`（Attempt 放宽）、`src/i18n/practice.{zh,en}.json`（新增 `play.*`、`stats.timing`、`stats.kind`）。
  - 限制：证据只有合成信号/伪造媒体流；节奏无延迟校准；起音依赖 rAF 帧率（每次起音约 30 ms 可见）；E2 附近低音分辨率弱；失真/效果会破坏色度匹配；单音扫弦可能判不确定；列表外和弦会被匹配到最近模板或判不确定；E2E 的伪造流不含节拍器点击（点击排除仅单测覆盖）；iPhone 与真吉他未验证。

未做：

- 音色模型（NAM）；Basic Pitch 转录（Phase 2 和弦用轻量色度模板代替，未与其对比）。Studio 的录音/监听/简易 Amp 见第 0 节。
- 阈值的真机调优、练习识别迁移到 AudioWorklet。
- LICENSE。

## 2. 复现命令 / Reproduction

Node **24.x**、npm **11.x**；本轮实际使用 24.24.0 / 11.21.3。

```powershell
npm ci
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run dev
```

- 开发：<http://127.0.0.1:5173/GT_trainer/>。
- 生产预览：`npm run preview`，打开 <http://127.0.0.1:4173/GT_trainer/>。`test:e2e` 需要先运行 `build`，并保持 4173 端口空闲。
- 麦克风需要安全上下文：localhost 或 HTTPS（Pages）可用；局域网 IP 的 http 无法开启麦克风。
- E2E 用 init script 替换 `getUserMedia`，改为可控的振荡器或噪声 MediaStream。Chromium 自带的 fake capture 无法改变音高，所以没有使用。这种方式测试的是真实的 AudioContext、AnalyserNode 和 pitchy 路径，但不能代替真实的麦克风和吉他。

## 3. 本轮验证 / Verification

| 检查 | 真实结果 |
|---|---|
| `npm run test` | 17 项通过：指板映射；合成正弦/带强二次谐波的低 E/A2/A3/E4/E5 识别；静音与噪声拒绝；调音偏差与最近空弦；稳定器（瞬态不判、单次判定、静音/重拨后再判）；麦克风错误分类；pitch class/严格八度/错弦/跳过判分 |
| `npm run build` | strict 类型检查与 Vite/PWA 构建通过（precache 11 项约 326 KiB） |
| `npm run test:e2e` | 14 项通过（移动与桌面 Chromium 各 7 项）：原点击流程 3 项（含缓存后离线）；监听流程 4 项：约束三项为 false、调音器 A2/5 弦/0 音分已调准与 +20 音分“调低”、弹 E4 判正确并自动下一题、切英文保留进度、错音判错并显示观测音、噪声只提示“不清楚”不计分、切后台释放音轨（readyState ended）、断开提示、权限拒绝提示与切换点击模式；权限请求未返回时切到点击模式，之后返回的音轨会被立即停止、不进入监听（去掉修复时该用例失败，音轨仍为 live）。一次全量运行中桌面端调音用例偶发失败 1 次，随后监听用例重复 3 轮 24/24、全量 14/14 通过；可能是时序抖动，未定位，后续如复现需排查 |
| 最新一轮（节拍器/跟拍/题型/统计） | `npm run test` 33 项通过（新增调度、跟拍窗口、屏蔽、统计、六弦逐根必须覆盖全部 6 弦/否则拒绝）；`npm run build` 通过；`npm run test:e2e` 26 项通过（新增 tests/tools.spec.ts 5 项 ×2 设备与“节拍器响时仍能判定”；逐根用例含窄品位/去掉一根弦被拒绝）；listening.spec `--repeat-each 4` 40/40。早前偶发失败原因已确认：追踪器需先听到约 60 ms 静音才会就绪，测试播放过早，现已在首次播放前等待 150 ms。390×844 浅色/深色截图已人工检查 |
| 合并轮（本提交） | `npm run test` 15 个文件 75 项通过；`npm run build` 通过（precache 13 项约 2.0 MiB，含懒加载 alphaTab 主块约 1.25 MB 与 Bravura woff2，未用 alphaTab worker 已排除；>500 kB chunk 警告来自 alphaTab）；E2E 38 项通过（移动+桌面 Chromium：点击 3、监听 6（含新增“切换模块释放麦克风并停止节拍器”）、工具 5、理论模块 5，各 ×2）；生产预览 `/GT_trainer/` 下 390 px 截图人工检查 |
| Phase 2 听我练（本地提交） | `npm run test` 16 个文件 96 项通过（新增 `playalong.test.ts` 21 项：各音阶音/对错/八度、起音检测与节拍器点击排除、早/在/晚分类、11 个和弦含 A7/D7/E7 识别、不确定/太短）；`npm run build` 通过；`npx playwright test` 46 项通过（新增 `tests/playalong.spec.ts` 4 项 ×2：音阶逐音对/错/噪声不判与统计、60 BPM 下 +300 ms 偏晚与 −300 ms 偏早、Em/Am 对与 E 判错及噪声不判、拒权提示/离开释放麦克风/点击备用） |
| 真实设备 | **未运行**：iPhone Safari 麦克风权限/AudioContext、真实吉他与环境噪声、阈值是否合适、Intel Mac、声卡 |
| Pages | 推送本分支触发 workflow（test、build、deploy）；线上确认结果见交付消息 |

已知限制和风险：

- 手机内置麦克风离吉他远时可能电平不足；高把位的低音弦泛音可能导致八度判断偏差。在默认的音名模式下影响较小。
- clarity 阈值 0.9 和噪声门可能需要按真机数据调整。
- 分析在主线程上运行，后台标签页的 rAF 会暂停（此时麦克风本就已释放）。

## 4. Git 与交付 / Delivery

- 远程 main 已快进到与部署分支相同的提交（仅为让 GitHub 首页显示最新 README）；没有建 PR。部署仍由 `yizu-degi-phase-one-fretboard` 触发。
- 本分支推送后由 [.github/workflows/pages.yml](../.github/workflows/pages.yml) 部署。
- 作者使用个人 noreply 邮箱，只在 git 命令中临时指定。
- 本文件不写自己所在提交的 SHA，最终 SHA 见交付消息。
- Phase 2「听我练」、Studio、FILE_INDEX 工具与统一 UI 已随最新一轮一起推送并部署（见 §0）。
- 另一设备接力：先 `git fetch origin`，再 `git checkout yizu-degi-phase-one-fretboard`（main 当前同一提交）。
- 若以后改由 main 部署，需要把 workflow 触发分支和 `github-pages` 环境的分支策略改为 main（本轮未改）。
- 理论模块分支已通过一次 merge 提交并入本分支（无强推）；`yizu-degi-phase-one-theory-modules` 不再需要单独维护。
- 本机 4173 端口若被占用，可临时复制 playwright.config.ts 改端口运行，副本不要提交，并加入 `.git/info/exclude`。
- 开发分支 `yizu-degi-phase-one-theory-modules` 与部署分支 `yizu-degi-phase-one-fretboard` 已指向同一提交；后续以部署分支为准。 `.github/workflows/ci.yml` 推送后会在每个分支运行，不影响 Pages 部署工作流。

## 5. 下一任务与接力 / Next Handoff

### iPhone 验收步骤

1. Safari 打开 <https://yiliang23333.github.io/GT_trainer/>。如之前打开/安装过：页脚出现“有新版本”时点“重新加载”；若仍是旧界面，完全关闭标签页或主屏幕 App 后重开（必要时下拉刷新两次）。新界面标志：顶部分组图标导航（指板/练耳/音阶/和弦/调内/乐句/录音室）。添加到主屏幕：Safari 分享按钮 →「添加到主屏幕」→「添加」。
2. 点“开启麦克风”，然后允许权限。逐根弹空弦，看音名、弦号和音分是否合理，把吉他调准。
3. 点“调好了，开始练习”。每次弹一个单音并让它响住，看判定、“听到 …”行和自动下一题是否稳定；故意弹错，确认会判错。
4. 切到其他 App 再回来，应提示“已停止并释放麦克风”，状态栏的麦克风指示应消失。
5. 拒绝权限，或改用“点击指板”模式，确认备用流程可用。
6. 记录误判、漏判和延迟的情况（机型、iOS 版本、环境、弦和品），作为调整阈值的依据。
7. 节拍器：开启后用耳朵和视觉拍点检查是否稳定，尤其是锁屏后会停止并提示；改 BPM、拍号和点按测速。
8. 跟拍练习：在练习设置中开启，开着节拍器弹题，确认点击音不会被判成弹奏，以及反应时间和超时的显示。若有误判，记录 BPM 和音量。
9. 题型：分别试指定弦、六弦逐根、0–5 / 9–12 品和只自然音；然后打开“练习统计”，查看正确率和易错音，刷新后数据应仍在。
10. 系统切换为深色模式，检查深炭色主题可读性；320/390px 下导航一屏可见全部 7 个模块。
11. 顶部导航进入“调内和弦与进行”“练耳”“乐句”，关闭静音开关后点播放：应能听到合成音，当前小节/音高亮；在指板页开着麦克风时切到其他模块，状态栏麦克风指示应消失。
12. “乐句”页应显示 alphaTab 六线谱；若在 iPhone 上加载失败，应显示纯文本 Tab 而不是空白。
13. 听我练：指板页点「听我练：音阶/和弦」→ 选 A 小调五声，逐音弹，记录误判；开节拍器并勾选节奏判断，记下早/晚读数与实际感觉的偏差（作为延迟校准依据）；和弦页依次扫 C/G/Am/E7 等，记录不确定/误认的和弦与是否用了效果。

未验证：
- iPhone 扬声器和麦克风同时工作时（节拍器与麦克风两个 AudioContext）的路由与音量；模块合成器在麦克风刚释放后的音量/路由是否恢复。
- alphaTab（约 1.25 MB）在旧 iPhone 上的渲染耗时与内存。
- 屏蔽窗口在真机上是否足够。
- 锁屏时节拍器的行为。
- Safari 的 IndexedDB 配额和清理策略。

### 后续候选任务

- 按真机数据调整 `src/audio/tracker.ts` 中的 DEFAULT_TRACKER 阈值。
- 必要时把分析迁移到 AudioWorklet。
- Studio 真机验收：Mac + 声卡选择输入/声道、电平与削波、Amp 旁通听感、录音导出在 DAW 中打开、循环叠录对齐（如偏移需加手动延迟校准）；iPhone Safari 上开启输入、录音回放、WAV 下载/分享、切后台释放。
- Studio 后续（需明确授权）：量化、波形、A/B、多轨、IndexedDB 保存录音、干/湿双路。
- 与音阶、和弦会话的结果合并。

### MiniMax Code 或其他工具接力

只需要仓库，不需要旧聊天记录。按 AGENTS → HANDOFF → ROADMAP → ARCHITECTURE → ADR 的顺序阅读，并按上方命令复现。每次先说明本次的小步范围。真机、权限、网络问题分别记录；不确定的写 TODO。不得写入 Token；提交、推送和部署需要明确授权。

当前没有 LICENSE，这不等于公共领域。仓库内没有受版权保护的歌曲谱、录音或课程素材；乐句均为原创。构建产物包含 alphaTab（MPL-2.0，未修改源码）与其 Bravura 字体（SIL OFL 1.1）：公开分发时须保留其许可证/版权声明（见 ADR-0002），Pages 部署即属于分发；`public/third-party-notices.txt` 由页脚链接，提供 MPL 源码地址与 OFL 全文，以及其余打包运行时依赖的声明（Dexie Apache-2.0 全文与 NOTICE；fflate、React/react-dom/scheduler、i18next、react-i18next、html-parse-stringify、pitchy、fft.js、Tonal 的 MIT 文本）。alphaTab 只在超过 10 小节或 2 个音轨时自动绘制“♪ alphaTab.net”署名（当前乐句不触发）；出现时不得隐藏或裁切。
