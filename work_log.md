# 工作日志（公开库）

> 只留当月；每条一行：`日期｜内容｜产物`。跨月的旧条目轮转到 `docs/log-archive/`（本库从空白起步）。
> 公开库之前的工作日志留在私有归档，不在本库。

## 2026-12

- 2026-12-08｜重构活动详情页（`event-detail.html`）信息层次与考勤分组：顶栏保留「活动详情」消除与头卡主标题重复，手机端日期与眉标并作顶行；签到/请假收束为统一圆角并列操作卡（保留 `#checkin-area` / `#leave-area` 兄弟 DOM 与确认弹窗，去除冗余说明文案，只保留同行按钮、四态印章或精简状态词）；考勤区五数手机端改「出勤率顶行 + 下排 4 格等宽」，新增「全部 / 已签 / 未签 / 请假」带人数角标分段筛选（`全部` 默认按未签→请假→已签排序，待批请假留未签并标注「请假待批」），合并时间与代签人为单列「签到信息」，普通团员隐藏空操作列、手机端隐藏空行告别满屏 `—`；`node --check` 与 `spec_check.py`（0 不一致）全过｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/event-detail.html`、`src/main/resources/static/band.css`

- 2026-12-08｜活动管理页（`admin-events.html`）新增「一句话速填」自然语言时间解析（单场/批量均支持中文日期、星期、时段与时长推算，配折叠「示例 ?」浮层提供可点示例与精准写法说明）及历史习惯复用（`沿用上次` 按钮 + 列表每场 `再排一场` 自动顺延一周），同时将「更早与已取消」改为默认完全折叠，并修复全站夜间模式输入框发白刺眼与 `color-scheme: dark` 缺失；10 条 NLP 单测与 `spec_check.py`（0 不一致）全过｜`docs/04-排练与声部课.md`、`src/main/resources/static/admin-events.html`、`src/main/resources/static/band.css`

- 2026-12-08｜新增全站 250ms 防闪烁加载延迟（`band-core.js` `BAND.dots` 极快请求不闪转圈、`band-shell.js` 手机首屏骨架屏 250ms 延迟触发）并升级活动管理页（`admin-events.html`）：单卡双模切换 + 信息分组分层（声部仅声部课展开）、布置成功后自动清空表单 + 行内确认条 + 列表新增行高亮、单场与批量布置前按「同日期且开始/结束时间任一项一致」检测未取消活动并弹窗列出冲突供二次确认；同步重构活动列表为网格对齐行卡（修复旧 `td display:flex` 错位），加入日历方块、即将到来/历史分组折叠、类型与隐藏已取消筛选及标题直达详情｜`docs/04-排练与声部课.md`、`src/main/resources/static/band-core.js`、`src/main/resources/static/band-shell.js`、`src/main/resources/static/band.css`、`src/main/resources/static/admin-events.html`

- 2026-12-08｜主页（`events.html`）美化升级：保留原问候语、去掉日期「今天」前缀并在手机端显示日期；Hero 升级为半露矢量黑胶唱片（`reduced-motion` 静止）；数据收束为独立「我的足迹」卡（顶栏在团陪伴天数+入团年份，下排 2×2：练习录音 / 累计出勤 / 已练曲目 / 原版主题色待办框），常用工具独立成 4 格圆标条，活动安排本周高亮、更早默认折叠；天气与天气寒暄已写入 `docs/14` 规格预留（本轮不写代码）；`spec_check.py` 0 不一致｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/events.html`、`src/main/resources/static/band.css`
- 2026-12-08｜将 `events.html` 页面与导航菜单名称由「活动」更名为「主页」：更新 `band-shell.js` 菜单总表与返回父页标题、`events.html` 文档标题及 `docs/14` 菜单说明；`node --check` 与 `spec_check.py`（0 不一致）通过｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/band-shell.js`、`src/main/resources/static/events.html`
- 2026-12-08｜升级「我的录音 · 本周练习卡」为方案 A 视觉 + 全完成自动收起：更新 `docs/14` §14.6.4，头栏改柔和主题微底加左侧色条，去冗余状态胶囊实现手机单行不折行（未交主色实心「去录」、已交柔化退后为轻按钮「再录」），全部提交后自动收起为单行柔和完成横幅并支持展开补录；`node --check` 与 `spec_check.py`（0 不一致）通过｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/recordings.html`、`src/main/resources/static/recordings.js`、`src/main/resources/static/band.css`
- 2026-12-08｜新增预置头像 `band-chubby-taichi`（太极黄胖胖）：对用户提供图片去白/灰底并居中裁切为 256×256 RGBA 透明 PNG，登记进 `vendor/avatars/manifest.json` 与 `SOURCE.md`（SHA256 已记）；`spec_check.py` 0 不一致｜`src/main/resources/static/vendor/avatars/band-chubby-taichi.png`、`src/main/resources/static/vendor/avatars/manifest.json`、`src/main/resources/static/vendor/avatars/SOURCE.md`
- 2026-12-08｜听录音界面新增 `0.5x` / `1x` / `2x` 播放倍速设置：更新 `docs/08` 与 `docs/14` 播放区规格，在 `recordings.html` 试听卡与 `recordings.js` 列表/管理卡的 `.rc-player` 时间行下方加入 `.rc-rate-row` 分段倍速按钮，支持播放前/中/暂停切换、页内各播放条同步以及切源/首次加载保持倍速；`node --check` 与 `spec_check.py`（0 不一致）通过｜`docs/08-练习录音与文件存储.md`、`docs/14-前端资源与样式规范.md`、`src/main/resources/static/recordings.html`、`src/main/resources/static/recordings.js`、`src/main/resources/static/band.css`
- 2026-12-07｜修复 iOS Safari/PWA 下节拍器与录音机无法同时运行的问题：在 `band-core.js` 新增 `BAND.setRecordingAudio(active)` 协调 `navigator.audioSession.type`（录音期间切为 `'play-and-record'` 且 `ensureAudio()` 不覆盖为 `'playback'`，`tick()` 兼容 `'interrupted'` 状态），在 `recordings.js` 启停 `getUserMedia` 时同步会话并在路由切换后自动恢复/重对齐节拍器时钟；`node --check` 与 `spec_check.py` 通过｜`src/main/resources/static/band-core.js`、`src/main/resources/static/recordings.js`、`debug_log.md`
- 2026-12-04｜录音管理视图接通头像与头像框：`RecordingAssignmentDtos.ManageMemberView` 与 `RecordingAssignmentService` 补齐 `avatar` / `avatarFrame` 字段，`recordings.js` 的 `.rm-av` 改走 `BAND.paintAvatar`；`RecordingAssignmentTests` 16/16、`spec_check.py` 0 不一致｜`docs/08-练习录音与文件存储.md`、`src/main/java/com/forband/recording/dto/RecordingAssignmentDtos.java`、`src/main/java/com/forband/recording/RecordingAssignmentService.java`、`src/main/resources/static/recordings.js`
- 2026-12-04｜修复名册与团员编辑头像框渲染问题，并将本周录音作业纳入活动页「待办」格：延后 `band-media.js` 的 `cleanupFrames()` 至下一帧回收避免 `members.html` 离屏批量建卡互相误杀；修复 `star-butterfly` 初始 `intro=0` 导致视口外首绘空白及浅色小头像（`.av-sm`）白底对比不足问题；`events.html` 待办格合并请假待批与本周未交录音作业总数，保持整格可点并平滑展开双项选择浮层（`spec_check.py` 0 不一致，Playwright 探针核验通过）｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/band-media.js`、`src/main/resources/static/events.html`、`src/main/resources/static/band.css`
- 2026-12-04｜#270 新增「蝶与星（`star-butterfly`）」Canvas 动态头像框：生成 `assets/still.webp` 预览图并登记 `manifest.json` / `SOURCE.md`，`band.css` 增加 `.band-avatar-frame--center`，`band-media.js` 拆分 `mountAvatarFrame` 并接入离屏珠光白蝶渲染器与惊蝶互动（`destroy()` 解绑监听、`html[data-theme="dark"]` 适配）；`mvn test` 327/327、`spec_check.py` 0 不一致｜`docs/14-前端资源与样式规范.md`、`src/main/resources/static/band-media.js`、`src/main/resources/static/band.css`、`src/main/resources/static/vendor/avatar-frames/manifest.json`、`src/test/java/com/forband/member/ProfileTests.java`

## 2026-11

- 2026-11-26｜录音页全面重构与精工升级：拆分 `recordings.html` 3850 行内联脚本至 `recordings.js`，升级录音墙（分段视图切换、本周练习进度条、可折叠周时间轨、内嵌声波播放台与播放态高亮、头像式点评抽屉）、录音台（工作室顶栏、双来源入口、实时录音控制台、批量工作区去套娃、节拍器 BPM 步进器）及管理视图视觉；`spec_check.py` 0 不一致、`recording_weekly_batch_probe.py` 67/67 通过｜`src/main/resources/static/recordings.html`、`src/main/resources/static/recordings.js`、`src/main/resources/static/band.css`
- 2026-11-18｜登记通用调音器串八度（规格侧）：44.1/48 kHz 合成 A2 上复现随二次谐波比例跳到 A3；`docs/18` §18.13 登记基频识别、真换八度及真机验收，交接单待用户编号；未改生产代码｜`docs/18-乐器调音器.md`
- 2026-11-19｜公开库起始：从私有仓库当前代码生成一个新历史的公开库，建立 PR + 两道 CI 的协作主线｜`LICENSE`、`交接单.md`、`AGENTS.md`
