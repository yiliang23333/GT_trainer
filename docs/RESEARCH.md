# 技术研究与约束 / Research & Constraints

日期：2026-12-09。**当前没有本项目设备实测数据或已安装依赖。** 下文区分已找到来源支持的事实、外部参考值和待核实事项；网页会变化，正式实现/发布前应再核对。

本轮通过网页搜索结果核对可检索的官方资料与仓库说明；未能逐页读取全文或审计依赖包。链接存在不等于其所有论断均已验证。

## 1. 音频延迟 / Audio Latency

| 场景 | 外部参考往返延迟 | 证据与限制 |
|---|---|---|
| iOS Safari Web Audio | 约 30–60 ms | AudioLab 文章给出的范围，不是本项目保证值 |
| 桌面浏览器 + 专用声卡，128-sample buffer | 约 8–15 ms | 同文讨论 48 kHz 与 128 样本配置，实际设备/浏览器仍待测 |
| 原生应用 + 同类声卡 | 约 4–8 ms | 同文的原生对比范围，并非所有原生应用都能达到 |

来源：[AudioLab — Real-time audio in the browser](https://audiolab.tools/insights/realtime-audio-in-the-browser)。上述范围已在可检索正文中找到；测量方法、完整设备矩阵与可复现实验条件仍需复核。

**规划含义**：手机 Web 不作为低延迟实时音箱监听的首选；识别、练耳与录音可以先做，但仍受环境噪声、处理窗口、算力和权限影响。桌面浏览器加声卡有希望满足少量监听需求，须先测再承诺。手机可优先使用硬件直通/独立耳机放大器听音色。

不要混淆：

- 往返监听延迟包括输入、处理和输出；128 样本不是整个往返路径。
- 识别反馈延迟还包含分析窗口、模型推理、稳定判定与 UI 呈现，不等于监听延迟。
- `AudioContext.baseLatency` / `outputLatency` 只能描述部分路径，不能直接当作完整输入到输出实测。
- 蓝牙、系统音频处理、采样率转换和声卡配置会改变结果；spike 应优先使用有线耳机并记录配置。

## 2. 浏览器输入与 PWA / Browser Audio & PWA

- `getUserMedia` 可在系统/浏览器暴露设备时使用 USB 声卡；可选设备不代表可任意选择所有硬件通道。
- 多通道、采样率、buffer 的控制有限；约束请求是协商，不是保证。记录实际 track settings / AudioContext 配置，不能假设浏览器接受了请求值。
- 麦克风采集要求安全上下文（HTTPS；本机 localhost 有开发例外）和用户许可；AudioContext 应由用户点击/触摸后启动或恢复，遵守浏览器自动播放规则。
- 可请求关闭回声消除、降噪和自动增益以保留吉他干声，但支持程度要检测；系统处理可能无法完全关闭。
- 断开设备、拒绝权限、切后台、锁屏或音频上下文暂停必须显示真实状态；不可承诺 iOS PWA 后台持续录音。
- GitHub Pages 提供静态 HTTPS 托管，不提供私有后端或账号同步。IndexedDB 受容量、浏览器清理和驱逐策略影响，不能作为唯一备份。
- PWA 是 Web 应用的安装/缓存方式，不降低音频硬件延迟、不绕开 Safari 权限，也不等同于原生音频引擎。

规范参考（实现前按目标浏览器复核）：[MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)、[MDN MediaTrackConstraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints)、[MDN Web Audio best practices](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Best_practices)、[MDN AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet)、[MDN storage quotas](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)。

## 3. Intel / Apple Silicon 与原生门槛

### Web 与原生 / Web vs Native

Web 使用同一前端路线覆盖 Intel 和 Apple Silicon（包括 M1/M2），没有 Xcode 编译门槛；**不是性能无差异**。浏览器/WebAssembly/模型后端的支持和速度须分别确认。

未来原生 macOS 应用可按 Xcode 标准架构配置构建通用二进制（Universal Binary），但须确认依赖同时支持 x86_64 / arm64，不能仅凭默认设置保证发布包兼容。参考：[Apple — Building a universal macOS binary](https://developer.apple.com/documentation/apple-silicon/building-a-universal-macos-binary)。

“Core ML 在 Intel 上走 CPU”是初始规划的简化说法：Intel Mac 没有 Apple Silicon 的 Neural Engine，CPU 可作为路径，是否还可用 GPU 取决于模型与 compute units 配置。**本项目尚未验证，不能断言所有 Intel Core ML 推理都仅使用 CPU。** 参考：[Apple MLComputeUnits](https://developer.apple.com/documentation/coreml/mlcomputeunits)。

### Xcode / TestFlight

| 项目 | 当前证据与状态 |
|---|---|
| 2026-04-28 上传门槛 | Apple 官方要求上传 App Store Connect 的相关平台 App 使用 Xcode 26 或更高，以及 iOS/iPadOS/tvOS/visionOS/watchOS 26 或更高 SDK；构建 SDK 门槛不等于最低可运行 OS |
| Xcode 26–26.3 与 macOS | 规划记录为 Sequoia 15.6+；本轮官方资料直接支持 Xcode 26 与 26.2 的该下限，26.1/26.3 逐项待核实 |
| Xcode 26.4+ 与 macOS | 规划记录为 Tahoe 26.2+；官方表中 26.4.1 可核对为 Tahoe 26.2–26.x；其他小版本各自复核，不把“+”理解为未来版本要求永不提高 |
| 2027-04 起要求 27 SDK | **待核实/TODO**：初始资料有此说法，本轮未找到可确认的 Apple 官方公告，不作为既定截止日期 |
| Sequoia 与 Intel MacBook | Apple 兼容列表包含 2018 起的相关 MacBook Pro 和 MacBook Air（Retina, 13-inch, 2020）；用户具体机型仍未提供 |
| Tahoe 与 Intel 的后续 | 二手报道引述 Apple：Tahoe 是最后支持 Intel 的 macOS；本轮未核对原始发布会声明，原始来源待补。不是所有可运行 Sequoia 的 Intel Mac 都能升级 Tahoe |
| TestFlight / 会员 | 发布者通常需要 Apple Developer Program，标准年费 US$99（地区价格/税费及豁免政策另查）；测试者不需要购买发布者会员 |

主要来源：

- [Apple — 2026-04-28 SDK minimum requirements](https://developer.apple.com/support/upcoming-requirements/requirement-20260428a)
- [Apple — Upcoming requirements](https://developer.apple.com/support/upcoming-requirements/)
- [Apple — Xcode SDK and system requirements](https://developer.apple.com/xcode/system-requirements/)
- [Apple — Xcode support](https://developer.apple.com/support/xcode/)
- [Apple — Xcode 26 release notes](https://developer.apple.com/documentation/xcode-release-notes/xcode-26-release-notes)
- [Apple — macOS Sequoia compatible computers](https://support.apple.com/en-us/120282)
- [Apple — Developer Program](https://developer.apple.com/programs/) 与 [Enrollment](https://developer.apple.com/programs/enroll/)
- [GSMArena — Tahoe and Intel support](https://www.gsmarena.com/macos_tahoe_26_is_the_last_version_for_intelpowered_macs_and_only_some_are_supported-news-68188.php)（二手报道）

用户规划提供的补充线索：[PTKD](https://ptkd.com/journal/app-store-xcode-26-sdk-requirement)、[CU Studio](https://custudio.com.tr/en/journal/ios-26-xcode-26-requirement)。本轮未读取这两页全文，特别是 2027 要求不能仅凭链接当作确认。

**已确认产品决定不变**：暂不开 Apple Developer 账号，先走 Web/PWA；iPhone Safari 添加到主屏幕。TestFlight/Xcode 的限制只影响后续原生评估，不阻塞 Web 文档或跨系统开发。

## 4. 开源库、模型与许可证 / Libraries & Licenses

下面是来源中可核对的许可证标识，不是法律意见或完整合规审计。尚未选定/安装具体版本；Phase 1 应核对实际发行包、传递依赖和资源文件，并保留所需声明。

| 组件 | 用途 / 状态 | 可确认的许可证 | 来源与注意点 |
|---|---|---|---|
| NeuralAmpModelerCore | 后续 NAM 推理内核 | MIT | [仓库](https://github.com/sdatkinson/NeuralAmpModelerCore)；不自动涵盖其他 NAM 项目或模型 |
| nam-web | 后续浏览器 WASM 音箱候选 | MIT | [HappySoftwareLabs/nam-web](https://github.com/HappySoftwareLabs/nam-web)；内部其他依赖也要审计 |
| Basic Pitch TypeScript | 已选多音转录基础，包名 `@spotify/basic-pitch` | Apache-2.0 | [spotify/basic-pitch-ts](https://github.com/spotify/basic-pitch-ts)；支持复音 AMT，不直接给出教学和弦判分 |
| Basic Pitch Python / 模型资源 | 算法与模型来源线索 | 待逐项核实 | [spotify/basic-pitch](https://github.com/spotify/basic-pitch)；不把 TS 仓库许可自动套给每个下载资源 |
| Core ML BasicPitchDemo | 原生可行性参考，非本项目依赖 | 待核实 | [第三方示例](https://github.com/john-rocky/CoreML-Models/tree/master/sample_apps/BasicPitchDemo)；示例不等于 Spotify 官方 Core ML SDK |
| tonal | 已选理论库 | MIT | [仓库](https://github.com/tonaljs/tonal)、[可检索许可证](https://github.com/tonaljs/tonal/blob/main/docs/LICENSE)；安装时核对发行包 |
| alphaTab | 已选谱面 / Tab 渲染 | MPL-2.0 | [LICENSE](https://github.com/CoderLine/alphaTab/blob/develop/LICENSE)；注意受覆盖文件的修改/分发义务，不误写 MIT |
| pitchy | 已选单音识别，McLeod | 0BSD | [仓库](https://github.com/ianprime0509/pitchy)；不要凭历史印象写成其他许可 |
| Tone.js | 可选调度/音频辅助 | MIT | [LICENSE](https://github.com/Tonejs/Tone.js/blob/dev/LICENSE.md) |
| React / TypeScript / Vite / vite-plugin-pwa | 已选前端与 PWA 工具 | 本轮未逐项核实 | Phase 1 按实际依赖版本核对 LICENSE / notices |
| Dexie / i18next / Vitest / Playwright | 已选存储、翻译与测试 | 本轮未逐项核实 | Phase 1 按实际依赖版本核对 LICENSE / notices |

Basic Pitch 的 TFJS 路线可供 Web 研究；Core ML 有第三方示例可参考。模型启动时间、内存、推理窗口与和弦稳定判定延迟均待测。色度模板匹配是备选，不是已经更换技术决定。

TONE3000 是免费社区模型的来源线索，不等于所有模型都获准重新分发。NAM/nam-web 的 MIT 只说明相应代码许可；模型、IR、soundfont、采样和歌曲须独立获得授权。**项目自身 LICENSE 仍为 TODO，暂不添加。**

## 5. 手机接口建议 / Mobile Hardware

先用 iPhone 自带麦克风尝试单音识别和练耳，不必先买接口。未接音箱的电吉他声音可能较弱，实际识别效果取决于拾音位置与环境；不要据此承诺所有环境都够用。

需要更干净的 DI 时，再考虑免驱/兼容 iOS 的吉他接口，按手机实际 USB-C / Lightning 接口选线材、转接与供电，优先带耳机输出，例如 IK iRig HD X 一类。购买前核对具体 iPhone、线材、系统版本和厂商兼容表。

手机听音色可考虑独立耳机放大器，例如 Boss Katana:GO、Fender Mustang Micro Plus 一类；这些是类别示例，不保证具有所需 USB DI、直通或浏览器输入功能。**先实测延迟，再决定购买。**

Mac 声卡可能是 PreSonus 系列，但型号未确认；不能按猜测选驱动或接口。手机接口尚未购买。

## 6. Phase 0 技术验证计划 / Spike Plan

**尚未执行，等待 MacBook/macOS 与声卡资料。** 仅规划，不在本任务创建实验代码。

| 试验 | 需要记录 | 判断与产出 |
|---|---|---|
| iPhone Safari / 主屏幕 PWA 输入 | iPhone/iOS、输入路径、权限、实际采样率、暂停/恢复、是否使用硬件处理 | 确认可采集、识别和录音的实际范围，失败需有明确提示 |
| 单音 / 和弦识别 | 干声样本、音域、噪声、模型/算法版本、期望/实际音符、置信度、反馈耗时 | 分开记录正确率与延迟；不能只展示一个“能工作”的案例 |
| Intel Mac Chrome + 声卡监听 | 机型/macOS、Chrome、声卡/驱动、buffer、采样率、接线、测量方法 | 测完整往返路径，比较软件监听与硬件直通 |
| Apple Silicon 对照 | 可获得的 M1/M2 等设备与同类配置 | 独立验证兼容与性能，不从 Intel 结果外推 |

不在无实测时编造准确率/延迟阈值。第一轮结果应包含原始条件、失败情况和限制，再确定可接受阈值与 Phase 2/3 降级策略。更新本文件、[ROADMAP](ROADMAP.md) 和 [HANDOFF](HANDOFF.md)。
