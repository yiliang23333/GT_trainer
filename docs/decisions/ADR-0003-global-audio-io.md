# ADR-0003：全局音频输入/输出 / Global audio I/O

状态：已采纳（2026-12-11，基于 ab600b4；已随 c2f2885 发布）

## 背景

用户使用外接声卡（PreSonus，型号未知）。之前只有录音室页的输入增益/Amp 生效，其他练习页各自开麦，也没有统一的输出音量；调音器提示在信号消失时立即清空，来不及转弦钮。

## 决定

1. **一个全局输入**（`src/ui/useMicrophone.ts` + `src/audio/microphone.ts`，界面 `src/ui/AudioBar.tsx`，挂在 App 外壳，所有页面可见）：
   - 只由用户点击开启；开启后顶栏始终显示状态点、电平与削波提示，可一键关闭。
   - 切到后台（`visibilitychange` hidden）、`pagehide`、点关闭时停止音轨并 close 上下文；进入录音室页时也释放（录音室继续使用自己的 `StudioEngine`，保持 `releaseEpoch`/`generation` 语义不变）。刷新后不会自动开麦。
   - 在练习页之间切换（指板、音阶、和弦……）保持同一个输入，不重复 `getUserMedia`；进行中的开启请求用 generation 去重。
   - 所选设备 ID 存 localStorage `gt-trainer.audio.v1`。下次用户开启时先用 `deviceId: { exact }`，设备不存在（Overconstrained/NotFound）时回退到默认输入并显示提示，不静默。
   - 输入增益 → 干声 Analyser 供音高检测（pitchy）。Amp（`src/audio/amp.ts`：高通 → 驱动 → tanh 整形 → 低通 → 电平）只接在**监听**支路上，检测不受失真影响。监听默认关闭；设备名像内置麦克风时开启监听需二次确认（防啸叫），提示用耳机。
   - iOS Safari 上输入设备选择由系统决定、标签可能为空，界面如实显示浏览器给出的列表；不提供输出设备选择（不使用/伪造 `setSinkId`，系统输出由操作系统设置）。
2. **主输出音量**（`src/audio/output.ts`）：每个 AudioContext 的所有输出都经过一个 master GainNode（`outputNode(context)`）再到 destination——节拍器、合成器（理论/练耳/乐句）、Jam、录音回放/Looper、Amp 监听、分轨播放和鼓组。默认 100%（等于原响度），可静音；设置持久化，变化时用 `setTargetAtTime` 实时应用到所有已存在的节点。只作用于输出，不影响录入电平/检测。
3. **Amp 预设**（`src/audio/ampPresets.ts`）：5 个原创通用名称（Clean、Blues、Rock、Lead、Heavy），不使用品牌/型号。选中后可微调，显示“已修改”，可恢复；可保存最多 8 个本机自定义预设（满了明确提示，不静默删旧）。
4. **调音提示保留**（`src/practice/tunerHold.ts`）：有信号时实时更新；信号断开 350 ms 内视为抖动不改变显示（防闪烁）；之后以弱化样式保留最后一次有效读数，**4 秒**后清空。理由：转弦钮并重新拨弦通常需要 2–3 秒，4 秒覆盖一次调整加重拨；更长会让过时读数误导下一根弦。

## 后果

- 检测与 Amp 分离：失真不降低识别准确度，但监听听到的是 Amp 音色。
- 多个 AudioContext 仍存在（输入、节拍器、合成器、录音室、分轨）；各自 master 节点读同一设置。iOS 上的上下文数量/路由待真机验证。
- 未验证：物理 iPhone、Intel Mac、PreSonus 真机的设备记忆/回退、延迟与监听耳感；自动化只用伪造设备与振荡器。