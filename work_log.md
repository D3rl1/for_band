# 工作日志（公开库）

> 只留当月；每条一行：`日期｜内容｜产物`。跨月的旧条目轮转到 `docs/log-archive/`（本库从空白起步）。
> 公开库之前的工作日志留在私有归档，不在本库。

## 2026-12

- 2026-12-04｜录音管理视图接通头像与头像框：`RecordingAssignmentDtos.ManageMemberView` 与 `RecordingAssignmentService` 补齐 `avatar` / `avatarFrame` 字段，`recordings.js` 的 `.rm-av` 改走 `BAND.paintAvatar`；`RecordingAssignmentTests` 16/16、`spec_check.py` 0 不一致｜`docs/08-练习录音与文件存储.md`、`src/main/java/com/forband/recording/dto/RecordingAssignmentDtos.java`、`src/main/java/com/forband/recording/RecordingAssignmentService.java`、`src/main/resources/static/recordings.js`
- 2026-12-04｜修复名册与团员编辑头像框渲染问题，并将本周录音作业纳入活动页「待办」格：延后 `band-media.js` 的 `cleanupFrames()` 至下一帧回收避免 `members.html` 离屏批量建卡互相误杀；修复 `star-butterfly` 初始 `intro=0` 导致视口外首绘空白及浅色小头像（`.av-sm`）白底对比不足问题；`events.html` 待办格合并请假待批与本周未交录音作业总数，保持整格可点并平滑展开双项选择浮层（`spec_check.py` 0 不一致，Playwright 探针核验通过）｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/band-media.js`、`src/main/resources/static/events.html`、`src/main/resources/static/band.css`
- 2026-12-04｜#270 新增「蝶与星（`star-butterfly`）」Canvas 动态头像框：生成 `assets/still.webp` 预览图并登记 `manifest.json` / `SOURCE.md`，`band.css` 增加 `.band-avatar-frame--center`，`band-media.js` 拆分 `mountAvatarFrame` 并接入离屏珠光白蝶渲染器与惊蝶互动（`destroy()` 解绑监听、`html[data-theme="dark"]` 适配）；`mvn test` 327/327、`spec_check.py` 0 不一致｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/band-media.js`、`src/main/resources/static/band.css`、`src/main/resources/static/vendor/avatar-frames/manifest.json`、`src/test/java/com/forband/member/ProfileTests.java`

## 2026-11

- 2026-11-26｜录音页全面重构与精工升级：拆分 `recordings.html` 3850 行内联脚本至 `recordings.js`，升级录音墙（分段视图切换、本周练习进度条、可折叠周时间轨、内嵌声波播放台与播放态高亮、头像式点评抽屉）、录音台（工作室顶栏、双来源入口、实时录音控制台、批量工作区去套娃、节拍器 BPM 步进器）及管理视图视觉；`spec_check.py` 0 不一致、`recording_weekly_batch_probe.py` 67/67 通过｜`src/main/resources/static/recordings.html`、`src/main/resources/static/recordings.js`、`src/main/resources/static/band.css`
- 2026-11-18｜登记通用调音器串八度（规格侧）：44.1/48 kHz 合成 A2 上复现随二次谐波比例跳到 A3；`docs/18` §18.13 登记基频识别、真换八度及真机验收，交接单待用户编号；未改生产代码｜`docs/18-乐器调音器.md`
- 2026-11-19｜公开库起始：从私有仓库当前代码生成一个新历史的公开库，建立 PR + 两道 CI 的协作主线｜`LICENSE`、`交接单.md`、`AGENTS.md`
