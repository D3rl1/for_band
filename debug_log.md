# 调试复盘（公开库）

> 只留当季；每条按六段式写（现象 / 根因 / 修法 / 验证 / 边界 / 教训）。旧季轮转到 `docs/log-archive/`。
> 公开库之前的复盘留在私有归档，不在本库。

## 速查表（症状 → 一句话结论）

| 症状 | 一句话结论 | 详情 |
|---|---|---|
| iOS Safari/PWA 节拍器与录音机无法同时启动 | `#271` 将 `navigator.audioSession.type` 设为 `'playback'` 后，与 `getUserMedia` 冲突并导致音频会话互相抢占/中断 | 见 2026-12-07 |

## 2026-Q4

### 2026-12-07｜iOS Safari/PWA 节拍器与录音机无法同时启动

- **现象**：iOS 18.7 Safari / 桌面快捷方式独立窗口下，录音页的节拍器和录音机无法同时启动或启动后另一方失效。
- **根因**：`#271`（2026-12-04）为提高 iOS 节拍器外放响度，在 `BAND.ensureAudio()` 中当 `navigator.audioSession.type` 为 `'auto'` 或 `'ambient'` 时将其设为 `'playback'`。但：① `getUserMedia` 启动后浏览器仍保持 `navigator.audioSession.type === 'auto'` 而非 `'play-and-record'`，导致后开节拍器时仍被强行切到纯播放模式 `'playback'`；② 先开节拍器再开录音时，`'playback'` 会话与麦克风采集冲突，且切换音频硬件路由会把 `AudioContext` 置为 `'interrupted'` 状态，`schedule()` 与 `BAND.tick()` 未恢复 `'interrupted'`。
- **修法**：① 在 `band-core.js` 新增 `BAND.setRecordingAudio(active)`，录音期间显式设为 `'play-and-record'`，`ensureAudio()` 在 `_recordingActive` 为真时保持 `'play-and-record'`、不覆盖为 `'playback'`，`tick()` 同步兼容 `ac.state === 'interrupted'`；② 在 `recordings.js` 的 `startRecording()` 调 `getUserMedia` 前调用 `BAND.setRecordingAudio(true)`，失败/取消/停录 `stopStream()` 时恢复 `false`，并在音轨路由切换后通过 `resumeMetroAfterRouteChange()` 及 `schedule()` 里的 `ac.resume()` 自动恢复并重对齐节拍器时钟。
- **验证**：`node --check src/main/resources/static/band-core.js`、`node --check src/main/resources/static/recordings.js` 通过；`python tools/spec_check.py` 0 项不一致。（iOS 真机端到端待部署后复测）
- **边界**：仅影响支持 `navigator.audioSession` 的 iOS Safari / WebKit 浏览器；在非录音场景（如 `metronome.html`）仍维持 `'playback'` 外放全音量。
- **教训**：浏览器里 `navigator.audioSession.type` 在 `getUserMedia` 运行时默认仍读作 `'auto'`，不能靠“非 `'play-and-record'` 才切 `'playback'`”来判断是否在录音；必须由录音状态显式协调会话类型，并兜底恢复 `AudioContext` 的 `'interrupted'` 状态。
