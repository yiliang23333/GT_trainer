# ADR-0006：Amp 效果链（内置 Web Audio 节点）/ Amp effects chain

状态：已接受（2026-12-14 已随 1365eb5 发布）。关联：[ADR-0003 全局音频输入/输出](ADR-0003-global-audio-io.md)。

## 背景 / Context

用户希望在日常练习（不只录音室）里有更完整的音色：增益/音色、三段 EQ、Clean/Blues/Crunch/Classic Rock/High Gain 预设，再加 reverb、delay、overdrive/distortion、compressor 与可保存的自定义设置；每个效果可独立启停、可微调。约束：音高检测仍用干声；总音量与输入权限/生命周期不变；兼容已有本机设置；不承诺零延迟；不加依赖。

## 决定 / Decision

### 2026-12-16 补充：音色文件、插件迁移和箱体 IR

- `GT-Trainer-Tone` JSON v1（≤128 KiB）明确声明固定顺序和完整 `AmpTone`，含各效果开关、未启用的参数和附带 IR。整链旁通按既有预设规则跟随本机；不含设备、监听、总音量、录音和其他预设。严格比对解析后的结构与值，未知版本、顺序或越界字段均拒绝；旧本机数据仍按原路径迁移。预览只编辑副本，确认另存，禁止同名覆盖及挤掉旧条目（最多 8 个），保存后再手动选择。
- [Apple 通道条设置](https://support.apple.com/en-au/guide/logicpro/lgcp35966da6/mac) 涵盖插件与发送，不是浏览器可执行的通用链。[Apple Space Designer](https://support.apple.com/guide/logicpro/use-impulse-responses-lgcef2af4d05/mac) 可加载独立 WAVE 响应，不能由此推定普通演奏 bounce、Logic patch、AU/VST 状态可直接转换。对照插件界面手动迁移时，EQ 为 120/750/3000 Hz、门限 dBFS、音量 dB、时间 ms/s、相对旋钮 0–10，不声称模型或音色完全一致。
- [ValhallaDelay 官方剪贴板 XML](https://valhalladsp.com/2020/11/30/valhalladelay-lofi-in-action/) 与[参数说明](https://valhalladsp.com/2019/04/16/valhalladelay-the-controls/)（2026-12-16 核对）：只认单个 `ValhallaDelay` 元素和版本，仅读取名称与 0–1 的 `Mix`、`Feedback` 位置，开启延迟。GT 是并联发送，不是插件等量干湿混合；插件反馈可达 200%，GT 只按位置映射并封顶 85%，不换算成插件实际增益。时间沿用当前值，请手调；同步、模式、调制等字段逐项列出，不解释专有曲线。未运行插件，不内置厂商预设。
- 仅用户有权使用的 RIFF/WAVE 单声道线性 PCM 16/24 bit，44.1/48/88.2/96 kHz，≤200 ms、≤64 KiB。验证头、块边界、位深、非静音和采样率，但不能鉴别一段音频是否确为脉冲响应。仅保留 PCM（Base64）、位深、采样率和开关，嵌入 `gt-trainer.audio.v1`，独立 JSON 和本机 ZIP 均带上；不得无权再分发。
- `AmpChain` 在 EQ 后用单声道 `ConvolverNode` 替代内置箱体的三个染色滤波器，保留 Tone 低通；按实际上下文采样率线性分配抽头，关闭自动归一化，系数绝对值之和限制为 1，卷积自身不放大输入峰值，后续级仍可能削波。该简化重采样不等同专业离线转换。切回内置箱体或旁通时断开卷积，干声检测不变。iPhone CPU、真实延迟与现场切换听感待测。

### 原有链路

1. **只用浏览器内置节点**：`DynamicsCompressorNode`、`WaveShaperNode`（2x/4x 过采样）、`BiquadFilterNode`、`DelayNode`、`ConvolverNode`、`GainNode`。不引入 Tone.js、AudioWorklet DSP 或 NAM。
2. **固定顺序**（`src/audio/amp.ts` 的 `AmpChain`）：`gate → comp → pedal(OD/Dist) → HPF 90 Hz → amp drive(tanh) → EQ → cab + tone → level → delay(send) → reverb(send)`，外加整链 master bypass。
3. **启停不重建图**：串联级（comp、pedal）用等功率交叉淡入在“效果/直通”间切换；send 级（delay、reverb）只改湿声增益。关闭的串联级只走直通，不额外引入处理延迟；所有参数用 `setTargetAtTime` 平滑，避免爆音。
4. **纯函数描述**（`src/audio/fx.ts`）：设置形状、范围、默认、逐字段校验/迁移和参数映射（压缩阈值/比例与自动补偿、踏板增益/音色、削波曲线、delay 反馈上限、确定性混响脉冲）都可单测。
5. **安全边界**：delay 反馈硬上限 < 0.85（重复必衰减）；削波曲线单调且限幅 ±1；High Gain 降低 level 补偿响度；压缩器有自动补偿使启停响度相近。
6. **预设与兼容**（`src/audio/ampPresets.ts`、`src/storage/audioSettings.ts`）：5 个原创名称预设；旧 `rock`→`classic-rock`、`heavy`→`high-gain`、`lead`→无（作为“已修改”保留原值）。旧存档缺失的效果字段一律解析为**关闭**（而不是新默认值），因此升级后旧音色听感不变。自定义预设保存整条链（最多 8 个，沿用原上限）。
7. **干声检测不变**：AmpChain 只在监听/录音支路；`microphone.ts` 的检测分支在输入增益之后、效果链之前。总音量仍是每个上下文的 master 节点，在 AmpChain 之后。

## 后果 / Consequences

- 无新依赖、无新权限；全局栏与录音室共用同一面板与设置。
- 延迟：关闭的效果不加处理延迟；开启 compressor 时浏览器实现可能带前瞻（Chromium 约 6 ms，规范未定义），WaveShaper 过采样带少量滤波延迟。**未在真机或环回测量**，界面不宣称零延迟，仍建议用声卡直通监听。
- iPhone 上同时开 4x 过采样、卷积混响与监听的 CPU 占用**未实测**；若出现爆音，后续可降为 2x 或缩短混响脉冲。
- 2026-12-15：门限 −80 至 −12 dB，默认 −50 dB、门关闭。整流与低通包络驱动增益，无前瞻；阈值太高可能截短延音。箱体用轻量 Biquad 组合提供开放/封闭选项，原版保留原低通；缺字段时门关、原版箱体，包括旧自定义预设。两者不影响干声检测。
- 短 WAV 箱体 IR 见上方补充；未做 NAM/捕获音色、调制类（chorus/phaser）。
