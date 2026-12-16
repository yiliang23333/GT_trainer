# GT Trainer — 吉他练习工作台 / Guitar Practice Studio

> **🎸 打开 Web App / Open the web app：<https://yiliang23333.github.io/GT_trainer/>**
>
> iPhone：用 Safari 打开 → 分享 → 添加到主屏幕。 / On iPhone: open in Safari → Share → Add to Home Screen.

把「音乐理论 → 指板可视化 → 真实弹奏反馈 → 风格应用 → 音色、Loop 与录音」连接成一个可定制的电吉他练习闭环，而不只是跟歌打分。

## 当前状态 / Status

**音色迁移**：练习页展开全局音频设置，或进入 Studio，在音色预设下打开「音色导入 / 导出」。GT JSON 可往返当前音色或已存预设。Logic Pro 等宿主中若使用 ValhallaDelay，可从插件预设菜单复制 XML，粘贴后核对湿声与反馈、手调延迟时间，再另存并选择预设。其他插件可对照参数手动迁移，或加载有权使用的短 WAV 箱体 IR。不能直接打开 Logic 通道条、Patch、AU/VST，也不能从普通录音还原效果链。

**WAV 导出**：Jam 录音结束后，可下载吉他 Solo 或吉他加当时的伴奏。请戴耳机，重录或离页前下载混音；录音库和备份仍只保留 Solo。分轨页暂停播放、关闭附加鼓组后，在混音器下方生成并下载 WAV。要导出整曲，请清除 A–B 并把光标移到开头；启用 A–B 则导出该段一遍。

**Phase 1–3 的最小可用版本已部署到上面的 Web App**。当前发布只快进 `main`；新版 Pages 工作流只接受 `main` 推送或手动选择 `main`，CI 另跑桌面和移动 Chromium。旧分支保留历史配置，不再同步。

- **换设备**：今日页下载完整 ZIP，另一设备选择备份、核对数量并确认替换。含设置、历史、课程进度、预设、Jam、和弦谱、录音与所有已存分轨，未加密，最多 256 MiB。请先备份目标设备，关掉其他标签页；大包建议用电脑。录音库也可单独下载 WAV 或打包全部录音。
- **跟练**：和声页开启实时判分和输入，四拍后跟弹；支持音级和部分开放和弦，不确定不计分，结果进统计，干净速度仍自报。Amp 增加噪声门和可选箱体。分轨暂停后可选 50%–100% 保调慢放；轨道共享时间轴，瞬态可能变软。分轨尚未真机验证。

- **今日 / Today**：首页（空 hash）给出一个主操作——10 题指板短练，以及薄弱音复练、音阶一遍、练耳 5 题；进度、完成结果与最近记录保存在本机，同一组只记一次。
- **练习**：指板找音（`#/fretboard`，先调音，再听弹奏判分；可点击作答）、节拍器与跟拍、题型/范围、本地统计；「听我练」音阶逐音、节奏早晚估算、11 个开放和弦扫弦识别（实验性）。
- **学习**：音阶与指型（CAGED/3NPS）、和弦构建、调内和弦与进行、练耳、原创风格乐句（alphaTab 六线谱；第一部分基础语汇 + 第二部分和声应用，每课“听示范→慢练→伴奏应用”，自报进度存本机，非评分）。
- **录音室 Studio**：主动开启输入、电平、Amp/Drive 旁通、监听（默认关）、录音回放与 WAV 导出、Looper 叠录；录完自动存入本机录音库（可播放、改名、导出、删除；循环可保存混音快照），只在本机、不上传。
- **Jam 伴奏 / Backing tracks**（`#/jam`）：Web Audio 合成鼓/贝斯/和弦（无采样），7 个原创风格预设（含「放 C 大调和弦，在 A 小调 vi 级里 Jam」、蓝调 shuffle、摇滚、放克 E 多利亚、爵士 ii–V–I、金属 E 弗里几亚、D 多利亚 vamp）；逐小节显示当前和弦、可用音阶与和弦音；可用调内级数自建进行并存本机；乐句卡可「用伴奏练」；可边听伴奏边录吉他干声到录音库；附经来源核实的参考乐曲卡（只含元数据与搜索链接），按当前和弦进行推荐并说明相关原因（同型/循环起点/骨架近似/同曲式/仅风格灵感）。
- **设备检查**（录音室）：设备名/声道/采样率/浏览器报告的延迟估计、语音处理是否已关、单侧声道提示、复制诊断信息；声卡真机检查清单见 [HARDWARE_TEST_PRESONUS](docs/HARDWARE_TEST_PRESONUS.md)。
- **效果器与和声练习（已发布）**：Amp 增益/音色、三段 EQ、压缩、过载/失真踏板、延迟（时间/反馈/混合）、混响，各自可开关；Clean / Blues / Crunch / Classic Rock / High Gain 预设可微调、恢复并存为自定义（全局栏与录音室通用，音高判断仍用干声，未承诺零延迟，见 [ADR-0006](docs/decisions/ADR-0006-amp-fx-chain.md)）。`#/harmony` 和弦转换与和弦音练习：三级 12 个原创练习（开放和弦换把、两拍一换、12 小节布鲁斯、F 横按、根音/三音/ii–V–I 导音），跟节拍器显示当前/下一和弦、按法与共同音，可一键带进 Jam 伴奏；进度为自报的“干净速度”，不是自动识别。乐句新增 Pop 风格与 Blues/Rock/Pop 基础原创乐句。
- **全局音频与我的分轨（已发布）**：所有页面顶栏的输入开关（选声卡一次，所有练习的判音都用它；离页/后台释放）、总音量与静音、5 个可微调 Amp 预设、调音提示保留 4 秒；`#/songs` 导入你自己有权使用的分轨（ZIP 或多文件），静音吉他/贝斯、独奏、A–B 循环、预备拍、按小节和弦与简单鼓组；附公开分轨来源清单（只链接原站，不转存）；另内置 3 首 ccMixter 上 Admiral Bob 的 CC 分轨练习曲（慢布鲁斯 Cm、南方摇滚 A、摇滚 105 BPM），点击才下载、存本机后离线可用，默认静音吉他。音频不属于项目代码许可，各按 CC BY / BY-NC 3.0 授权，署名见 `public/stems/*/ATTRIBUTION.txt`。见 [ADR-0003](docs/decisions/ADR-0003-global-audio-io.md)、[ADR-0004](docs/decisions/ADR-0004-user-imported-stems.md)、[ADR-0005](docs/decisions/ADR-0005-builtin-cc-stems.md)。
- 统一的浅色/深色界面，按练习/学习/录音分组导航；中英双语，PWA 离线。

真实 iPhone 麦克风/真吉他、Intel Mac 与 PreSonus 声卡尚未验收，节奏、叠录与伴奏延迟未校准，见 [HANDOFF](docs/HANDOFF.md)。

- **Web 优先（PWA）**：先覆盖手机练习与桌面扩展功能；iPhone 通过 Safari「添加到主屏幕」使用，暂不走 TestFlight。
- **听辨有两个方向**：App 听你弹（单音、和弦、节奏反馈）；App 放音、你辨认（练耳）。
- **学习核心**：指板音名、音阶与指型、三和弦/七和弦构建、调内和弦与进行、原创风格乐句。
- **使用目标**：移动端优先练习；桌面端逐步加入声卡、少量音色/Looper/录音功能。兼顾 Intel Mac 与 Apple Silicon（M1/M2 等），实际音频性能须分设备验证。
- **界面语言**：中文与英文（`zh` / `en`）；项目文档以中文为主。

已选技术栈为 React、TypeScript、Vite、PWA、GitHub Pages；理论、内容数据与 UI 解耦，保留未来原生音频壳的可能性。详见 [技术栈 ADR](docs/decisions/ADR-0002-tech-stack.md)。

## 本地运行 / Run Locally

使用 Node 24.x、npm 11.x（本轮验证 24.24.0 / 11.21.3）。在仓库目录执行：

```powershell
npm ci
npm run dev
```

打开终端给出的地址并带上 `/GT_trainer/`（默认 <http://127.0.0.1:5173/GT_trainer/>）。

```powershell
npm run test
npm run build
npx playwright install chromium
npm run test:e2e
npm run preview
```

端到端测试自动启动生产预览的 4173 端口，执行前必须先构建且该端口空闲。`preview` 默认地址为 <http://127.0.0.1:4173/GT_trainer/>。开发服务器不启用离线缓存；生产预览首次在线访问显示“离线练习已就绪”后可断网重新加载。更新需用户确认重新加载；重新加载会重置题目、计数与语言，切换语言本身不会重置。练习统计、短练记录与录音库保存在本机 IndexedDB（不上传；浏览器清理网站数据可能删除，重要录音请导出 WAV）；语言与指板设置保存在 localStorage；麦克风/输入只在用户点击后开启，刷新后不会自动开麦或播放。

手机指板可横向滚动；所有弦/八度上的同音名均接受。Tab / Shift+Tab 移动焦点，Enter / 空格作答，反馈后焦点到下一题；下一题回到第一个位置。音名采用升号标准拼写，等音关系有说明。

Pages 子路径、manifest 和离线壳已在本地生产预览验证。`npm run docs:index` 重新生成 [FILE_INDEX](docs/FILE_INDEX.md) 文件表，`npm run docs:check` 检查同步（CI 运行）。

**Studio（已部署）**：`#/studio`（如 <http://127.0.0.1:5173/GT_trainer/#/studio>）可开启浏览器输入（内置麦克风或声卡），看电平，开关 Amp/Drive，录音、回放、导出 WAV，录循环并叠录。监听默认关闭，请戴耳机再开；完成的录音自动存入本机录音库，循环需手动保存混音快照；所有音频只在本机。真实声卡、Intel Mac、iPhone 未测。

## 文档导航 / Documentation

| 文档 | 用途 |
|---|---|
| [AI_START_HERE](AI_START_HERE.md) | 给新 AI（Claude、MiniMax Code、Codex 等）的单文件接手说明：clone 后把它发给 AI 即可继续开发 |
| [AGENTS](AGENTS.md) | 所有 AI 编码工具的入口，含 MiniMax Code |
| [CLAUDE](CLAUDE.md) | 指向统一 AI 入口 |
| [HANDOFF](docs/HANDOFF.md) | 当前进展、阻塞、下一步与换设备交接 |
| [ROADMAP](docs/ROADMAP.md) | Phase 0–4、MVP 边界与验收标准 |
| [VISION](docs/VISION.md) | 产品定位、参考产品与功能模块 |
| [RESEARCH](docs/RESEARCH.md) | 音频/平台约束、参考数据、许可证与来源 |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | 计划中的分层与音频信号链 |
| [CONTENT GUIDE](docs/CONTENT_GUIDE.md) | JSON 内容格式草案与版权规则 |
| [ADR-0001](docs/decisions/ADR-0001-web-first.md) | Web 优先与后续原生音频壳 |
| [ADR-0002](docs/decisions/ADR-0002-tech-stack.md) | 技术栈与分层复用决定 |
| [FILE INDEX](docs/FILE_INDEX.md) | 当前全部文件/目录索引 |

换设备或换 AI 时，按 **AGENTS → HANDOFF → ROADMAP → ARCHITECTURE → 相关 ADR** 阅读；每次工作结束更新 HANDOFF 和 FILE INDEX。

## 当前待确认 / Open Questions

MacBook 的具体型号与 macOS 版本、Mac 声卡型号（可能为 PreSonus，未确认）、手机接口选择，以及是否添加项目 LICENSE。暂不添加 LICENSE；公开仓库不等于授予开源使用许可。

不内置受版权保护的歌曲谱、录音或 Guitar Playback 课程内容。风格示例以原创为主，参考资料只链接原出处。
