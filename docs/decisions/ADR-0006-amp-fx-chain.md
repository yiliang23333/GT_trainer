# ADR-0006：Amp 效果链（内置 Web Audio 节点）/ Amp effects chain

状态：已接受（2026-12-14 已随 1365eb5 发布）。关联：[ADR-0003 全局音频输入/输出](ADR-0003-global-audio-io.md)。

## 背景 / Context

用户希望在日常练习（不只录音室）里有更完整的音色：增益/音色、三段 EQ、Clean/Blues/Crunch/Classic Rock/High Gain 预设，再加 reverb、delay、overdrive/distortion、compressor 与可保存的自定义设置；每个效果可独立启停、可微调。约束：音高检测仍用干声；总音量与输入权限/生命周期不变；兼容已有本机设置；不承诺零延迟；不加依赖。

## 决定 / Decision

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
- 未做：模型化箱体 IR 导入、NAM/捕获音色、调制类（chorus/phaser）。
