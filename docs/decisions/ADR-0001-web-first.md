# ADR-0001：Web 优先，保留原生音频壳 / Web First

- 日期 / Date：2026-12-09
- 状态 / Status：已接受；Phase 1 指板 Web/PWA 最小实现已开始，未部署/未真机验收
- 相关：[ADR-0002](ADR-0002-tech-stack.md)、[RESEARCH](../RESEARCH.md)、[ROADMAP](../ROADMAP.md)

## 背景 / Context

用户主要在移动端练习，需要指板、理论、练耳和 App 听真弹；桌面端希望连接声卡并逐步增加音色、Loop、录音/混音。使用 Intel MacBook，同时要求兼顾 M1/M2 等 Apple Silicon。开发还需能跨设备、跨 AI（包括 MiniMax Code）交接。

用户暂不开 Apple Developer Program，先考虑清楚方案，不写应用代码。手机低延迟音箱监听与普通理论/识别练习是不同问题，不能用前者阻塞后者。

## 决定 / Decision

选择 **Web/PWA 优先 + 后期可选原生音频壳**：

- 先使用 React/TypeScript Web 应用，部署 GitHub Pages；iPhone 通过 Safari「添加到主屏幕」使用，不使用 TestFlight 分发本项目。
- 理论引擎、JSON 内容、练习规则与 UI/平台音频隔离；先完成核心学习闭环。
- 手机先以理论、练耳、识别和轻量录音为目标；低延迟实时音箱监听暂不承诺。
- 桌面浏览器 + 声卡先评估少量音频工具。确有手机低延迟需求且实测支持时，再评估 Swift 或 WKWebView + 原生音频桥接。

“先用 Web 覆盖约 80% 功能”是规划的优先级表达，**不是按功能计数得出的已验证覆盖率，也不是验收指标**。

## 备选方案 / Alternatives

延迟数字均来自 [RESEARCH](../RESEARCH.md) 的外部参考，未在用户设备复现。

| 路线 | 优点 | 限制 / 成本 | 结论 |
|---|---|---|---|
| 仅 Web/PWA | 理论/练耳迭代快；Intel 无 Xcode 门槛；Windows 等系统也能开发测试；适合跨 AI 协作；GitHub Pages 可免费静态托管 | iOS Safari 往返约 30–60 ms 的外部参考不适合低延迟监听；输入/采样率/buffer 控制有限；识别/录音仍需验证 | 作为第一阶段平台，但不排除以后原生 |
| 原生 Swift | 原生 + 声卡约 4–8 ms 的外部参考；可研究 AUv3 宿主等深度音频能力 | 原生不保证固定延迟；需要兼容 Xcode 的 Mac；本地 Apple 原生编译测试依赖 macOS；TestFlight 分发通常需 US$99/年会员 | 现在不选 |
| Web 优先，后期原生壳 | 先实现学习价值；保留低延迟音频升级路径；内容和理论可复用 | 后续需桥接/重实现平台音频、验证同步与生命周期；原生阶段仍有 Mac/Xcode/分发成本 | **选定** |

原生方案中的会员费用是分发/TestFlight 门槛，不等于写 Swift 代码或所有本地试验都必须先付费。Xcode 26 系列各版本的 macOS 下限及未来 SDK 要求须逐项查官方资料，不能用未经确认的 2027 时间表做决定。

## 后果 / Consequences

正面：无需先开 Apple Developer 账号；手机与 Intel/Apple Silicon 桌面共享 Web 功能；以文档、纯理论与数据层降低换 AI/设备成本。

代价：浏览器音频硬件控制、后台行为、离线存储和低延迟能力受限；UI 相同不代表各设备性能一致。不能承诺 PWA 的后台录音或完整 DAW 能力。

风险控制：先做设备 spike、使用干声识别、显式显示权限/暂停状态、默认关闭监听；必要时建议硬件直通或独立耳机放大器。仅当验证结果或用户目标变化时通过新 ADR 修改本决定，不静默改成原生优先。
