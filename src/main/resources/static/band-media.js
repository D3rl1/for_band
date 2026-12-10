'use strict';

Object.assign(BAND, {

  /**
   * 预置头像清单在本地的两份表示：`avatarIndex`（`id → 清单条目`，给 `paintAvatar` 同步查）
   * 与 `avatarList`（清单原文，给「个人页」渲染选择网格）。条目可带可选字段
   * `stillFile`（减少动态效果时的静帧）与 `animated`（#253：分组唯一依据）。
   * `avatarIndex === null` = 还没就绪。权威永远是 `vendor/avatars/manifest.json` 那一份
   * （docs/14 §14.6.4：**别在别处再抄一遍**），这里只是把它搬进内存一次。
   */
  avatarIndex: null,
  avatarList: [],
  avatarCall: null,
  /**
   * 本人当前有效的限定头像资格（#266）：`Map<avatarId, batch|null>`。
   * `null` = 还没就绪；请求失败按空 Map 处理——**失败即隐藏**：宁可让限定项不出现，
   * 也不能把没资格选的项摆出来（保存时后端还会再拦一次）。
   */
  avatarGrants: null,
  avatarGrantsCall: null,
  /** 已画过的头像（元素 → member）：`prefers-reduced-motion` 变了要**就地重画**，不能等下次刷新。 */
  paintedAvatars: new Map(),
  avatarMedia: null,

  /**
   * 头像框清单（docs/14 §14.6.4「秋日树框」）。与头像清单一样，权威只有
   * `vendor/avatar-frames/manifest.json` 那一份；`frameIndex === null` = 还没就绪。
   * 每条至少带 `{id, name, dir, file}`，`dir` 下的 `assets/` 是运行素材。
   */
  frameIndex: null,
  frameList: [],
  frameCall: null,
  /** 当前挂着的框实例（元素 → controller）。重画 / 清空时必须先 destroy，否则 RAF 与 observer 会泄漏。 */
  paintedFrames: new Map(),
  frameImages: new Map(),

  /** 收下清单：同时建索引与原文，并**写穿会话缓存**（隐私模式下 `sessionStorage` 会抛，忽略即可）。 */
  adoptAvatars(list) {
    this.avatarList = list;
    this.avatarIndex = new Map(list.map((item) => [item.id, item]));
    try {
      sessionStorage.setItem('band_avatars', JSON.stringify(list));
    } catch (e) { /* 隐私模式：忽略 */ }
    this.repaintAvatars();   // 新清单可能带来 stillFile / 新条目：已画的头像按最新元数据重取文件
  },

  /**
   * 取预置头像清单（**永不 reject**：拿不到就当空清单，界面全部回退姓名首字——
   * 比抛出去拖垮整条 `renderNav` 安全得多）。同一页里多处调用只发一次请求。
   */
  avatars() {
    if (this.avatarCall) {
      return this.avatarCall;
    }
    this.avatarCall = fetch('/vendor/avatars/manifest.json')
      .then((res) => res.json())
      .then((data) => {
        // 只收齐了 id 与 file 的条目：缺 file 的条目前端paint不出来（会回退首字），
        // 那种写法属于清单自身出错——由 ProfileTests 里那条"每条 file 都真的在磁盘上"的断言兜住
        const list = ((data && data.avatars) || [])
          .filter((item) => item && item.id && item.file)
          .map((item) => {
            // 只搬清单里显式写了的可选字段；旧条目不补默认值（省略 = 静态），别按后缀 / id 猜分组
            // #260：description 是可选纯文本说明，定稿后随素材写进同一份清单；
            // 空 / 非字符串按“无说明”兼容（前端只存合法字符串，渲染时再判空）。
            const out = { id: item.id, name: item.name || item.id, file: item.file };
            if (typeof item.description === 'string') out.description = item.description;
            if (item.stillFile) out.stillFile = item.stillFile;
            if (item.animated === true) out.animated = true;
            // #266：`scope: "grant"` = 限定头像，必须有发放资格才能选。其余写法一律当公共头像
            // （限定是例外，不能靠"忘了写字段"把公共头像误关起来）。
            if (item.scope === 'grant') out.grantOnly = true;
            return out;
          });
        this.adoptAvatars(list);
        return this.avatarIndex;
      })
      .catch((e) => {
        // 清单没入库 / 网络坏了：留痕但不打扰用户（头像全部回退姓名首字，页面照常可用）
        console.warn('预置头像清单读取失败，头像回退姓名首字', e);
        this.avatarIndex = new Map();
        return this.avatarIndex;
      });
    return this.avatarCall;
  },

  /**
   * 取本人有效的限定头像 id 列表（#266）。与 {@link #avatars} 一样**永不 reject**：
   * 拿不到就按空集 ⇒ 限定项不显示（失败即隐藏），公共头像与页面其它功能照常。
   * 同一页里多处调用只发一次请求；登录 / 登出由页面整页跳转，不在这里跨账号复用。
   */
  myAvatarGrants() {
    if (this.avatarGrantsCall) {
      return this.avatarGrantsCall;
    }
    this.avatarGrantsCall = fetch('/api/me/avatar-grants')
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        const list = body && Array.isArray(body.data) ? body.data : [];
        // 每条 {avatarId, batch}；batch 供选中区显示「纪念限定 · 批次名」，可空。
        this.avatarGrants = new Map(list
          .filter((g) => g && typeof g.avatarId === 'string')
          .map((g) => [g.avatarId, typeof g.batch === 'string' && g.batch ? g.batch : null]));
        return this.avatarGrants;
      })
      .catch((e) => {
        console.warn('限定头像资格读取失败，本次不显示限定项', e);
        this.avatarGrants = new Map();
        return this.avatarGrants;
      });
    return this.avatarGrantsCall;
  },

  /** 每页开画前**同步**读一次会话缓存，让"本会话后续跳页"的首帧就能画对头像（不用等请求回来）。 */
  loadCachedAvatars() {
    if (this.avatarIndex) {
      return;
    }
    try {
      const raw = sessionStorage.getItem('band_avatars');
      if (raw) {
        this.adoptAvatars(JSON.parse(raw) || []);
      }
    } catch (e) { /* 隐私模式 / 内容坏了：当作没有 */ }
  },

  /** 收下框清单：建索引 + 写穿会话缓存，并重画已挂过的头像（框清单可能晚于头像到达）。 */
  adoptFrames(list) {
    this.frameList = list;
    this.frameIndex = new Map(list.map((item) => [item.id, item]));
    try {
      sessionStorage.setItem('band_avatar_frames', JSON.stringify(list));
    } catch (e) { /* 隐私模式：忽略 */ }
    this.repaintAvatars();
  },

  /** 取头像框清单（**永不 reject**：拿不到就当空清单，头像照常显示，只是不挂框）。 */
  frames() {
    if (this.frameCall) {
      return this.frameCall;
    }
    this.frameCall = fetch('/vendor/avatar-frames/manifest.json')
      .then((res) => res.json())
      .then((data) => {
        const list = ((data && data.frames) || [])
          .filter((item) => item && item.id && item.dir)
          .map((item) => {
            const out = {
              id: item.id,
              name: item.name || item.id,
              dir: item.dir,
              file: item.file || 'still.webp',
              animated: item.animated === true,
            };
            // 与头像同一口径（#260）：description 可选纯文本，只搬显式写了的那一条；
            // 空 / 非字符串按“无说明”兼容，渲染时再判空。
            if (typeof item.description === 'string') out.description = item.description;
            // 渲染器分派（docs/14 §14.6.4）：`render` 缺省 = leaves（秋日树那套原始实现）。
            if (typeof item.render === 'string') out.render = item.render;
            // 雪花类框的自有参数；服务端目录不读这个字段，只在清单里传给前端。
            if (item.snow && typeof item.snow === 'object') out.snow = item.snow;
            // 作者署名（2026-12-10）：装扮格右下角显示 by XXX；缺省按「无名氏」。
            if (typeof item.author === 'string' && item.author.trim()) out.author = item.author.trim();
            return out;
          });
        this.adoptFrames(list);
        return this.frameIndex;
      })
      .catch((e) => {
        console.warn('头像框清单读取失败，本次不挂框', e);
        this.frameIndex = new Map();
        return this.frameIndex;
      });
    return this.frameCall;
  },

  /** 页面首帧同步读会话缓存（与头像缓存同一策略）。 */
  loadCachedFrames() {
    if (this.frameIndex) {
      return;
    }
    try {
      const raw = sessionStorage.getItem('band_avatar_frames');
      if (raw) {
        this.adoptFrames(JSON.parse(raw) || []);
      }
    } catch (e) { /* 隐私模式 / 内容坏了：当作没有 */ }
  },

  /**
   * 画头像（**唯一入口**）：**有 `avatar` 且 `id ∈ 预置清单` 才画图，否则回退姓名首字**
   * （docs/14 §14.6.4「名单里的头像」；清单校验收在这里，所以**哪里调它哪里就有保护**）。
   * ⚠️ 所有调用点（侧栏头像行 / 个人栏 / **欢迎过渡的落点** / 名册 / 考勤明细）都**保留外层容器**、
   * 只换里面的内容——过渡是 FLIP，**靠量那个容器的坐标**，把容器本身换成 `<img>` 就会飞到空元素上。
   * <p>
   * ⚠️⚠️ 判据是"**id 在不在清单**"，**不是"图加载成不成功"**——所以这里**故意不给 `<img>` 挂 `onerror` 回退**：
   * 清单里 `file` 写错时必须**看得见坏图**（`交接单.md` `#37` 的验收就是这么要求的）。
   * 给 `<img>` 加兜底会把这类错误静默吃掉，与那条验收直接冲突。
   */
  paintAvatar(el, member) {
    this.scheduleCleanupFrames();   // 列表筛选 / 重绘会整块换 DOM：延后到本轮挂载完成后回收已离屏的框实例，避免批量离屏构建互相误杀
    const avatar = member && member.avatar;
    const item = avatar && this.avatarIndex ? this.avatarIndex.get(avatar) : undefined;
    const file = item ? this.avatarFile(item) : undefined;
    const frameId = member && member.avatarFrame;
    const frame = frameId && this.frameIndex ? this.frameIndex.get(frameId) : undefined;

    // 框是独立装饰层：先拆旧的（含 RAF / observer），再重建头像内容。
    // 2026-12-10 用户要求「雪花连续循环、不要断」：
    // 同一颗头像只要 头像 / 框 / 姓名 没变就**不重建**——否则每次 renderCard()、列表重绘、
    // 甚至打字触发的一次重画，都会 destroy 掉 canvas、雪花从 0 秒重新淡入，看起来像"断了一下"。
    const sig = JSON.stringify([avatar, frameId, member && member.name]);
    if (el.__bandAvatarSig === sig && el.querySelector('.band-avatar-inner') && (!frameId || el.querySelector('canvas.band-avatar-frame'))) {
      return;
    }
    el.__bandAvatarSig = sig;

    this.destroyAvatarFrame(el);
    el.textContent = '';
    el.classList.add('band-avatar-host');

    const inner = document.createElement('span');
    inner.className = 'band-avatar-inner';
    el.appendChild(inner);

    if (file) {
      this.watchAvatarMotion();
      const img = document.createElement('img');
      img.className = 'av-img';
      img.alt = '';
      img.src = '/vendor/avatars/' + encodeURIComponent(file);
      inner.appendChild(img);
    } else {
      // ① 没选头像 ② 清单外的旧 id ③ 清单还没就绪 / 读不到 ④ 清单里 file 为空 —— 四种都回退姓名首字
      inner.textContent = Array.from((member && member.name) || '?')[0];
    }

    // 有头像或有框都要记住：框清单晚到时还要重画（只是首字 + 框也算“画过”）。
    if (file || frameId) this.paintedAvatars.set(el, member);
    else this.paintedAvatars.delete(el);

    if (frame) {
      this.mountAvatarFrame(el, frame);
    } else if (frameId && !this.frameIndex) {
      // 清单还没到：先画头像，框清单到达后 adoptFrames() 会重画这一颗。
      this.frames();
    }
  },

  /** 清空一个头像容器（含框实例）。侧栏退出登录等直接 `textContent=''` 的地方改用这个，避免框的 RAF 泄漏。 */
  clearAvatar(el) {
    if (!el) return;
    this.destroyAvatarFrame(el);
    this.paintedAvatars.delete(el);
    el.textContent = '';
  },

  destroyAvatarFrame(el) {
    const controller = this.paintedFrames.get(el);
    if (controller) {
      controller.destroy();
      this.paintedFrames.delete(el);
    }
  },

  /** 回收已经不在文档里的框实例（列表整体重绘后旧节点不会自己 destroy）。 */
  cleanupFrames() {
    for (const [el, controller] of this.paintedFrames) {
      if (!el.isConnected) {
        controller.destroy();
        this.paintedFrames.delete(el);
      }
    }
  },

  /** 延后到下一帧（或微任务）回收离屏框，避免批量离屏创建卡片时前一张卡被后一张卡误杀。 */
  scheduleCleanupFrames() {
    if (this.frameCleanupRaf) return;
    const run = () => {
      this.frameCleanupRaf = 0;
      this.cleanupFrames();
    };
    this.frameCleanupRaf = typeof requestAnimationFrame === 'function'
      ? requestAnimationFrame(run)
      : setTimeout(run, 0);
  },

  /** 头像框运行素材的图片缓存：同一个文件只加载一次，多个头像共用。 */
  frameImage(url) {
    const key = String(url);
    if (this.frameImages.has(key)) return this.frameImages.get(key);
    const promise = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('头像框素材加载失败：' + key));
      img.src = key;
    });
    this.frameImages.set(key, promise);
    promise.catch(() => this.frameImages.delete(key));
    return promise;
  },

  /**
   * 挂一个头像框（docs/14 §14.6.4）：按 `item.id` 分发到对应渲染器。
   * - 框是 `el` 的**兄弟层**：头像内容在 `.band-avatar-inner` 里被裁成圆，装饰画在 canvas 上、
   *   允许溢出到容器外（`pointer-events:none`，不挡点击）。
   * - `prefers-reduced-motion`、离屏、页面隐藏、素材失败都只影响装饰，原头像保持。
   */
  mountAvatarFrame(host, item) {
    if (item && item.id === 'star-butterfly') {
      return this.mountStarButterflyFrame(host, item);
    }
    const kind = item && typeof item.render === 'string' ? item.render : 'leaves';
    if (kind === 'sprite') return this.mountSpriteFrame(host, item);
    if (kind === 'snow') return this.mountSnowFrame(host, item);
    if (kind === 'snow') return this.mountSnowFrame(host, item);
    return this.mountLeafFrame(host, item);
  },

  /**
   * 图片类框（静态）：清单 `render: "image"` 直接贴 `still.webp` 整张挂件，
   * **不建 canvas、不跑 RAF**——"静态"就是零开销；文字/图形都烘焙在图里（docs/14 §14.6.4）。
   */


  /**
   * 帧序列框（`render: "sprite"`）：按 `sprite.fps` 轮播 `assets/frame-1..N.webp`，
   * **低帧率**是刻意的——用户要的就是"一帧一帧、略感卡卡"的手绘动效。
   * `prefers-reduced-motion` 下只显示第 1 帧、不起定时器。
   */
  mountSpriteFrame(host, item) {
    if (this.paintedFrames.has(host)) return this.paintedFrames.get(host);
    const img = document.createElement('img');
    img.className = 'band-avatar-frame band-avatar-frame--wide';
    img.setAttribute('aria-hidden', 'true');
    img.alt = '';
    const conf = item.sprite || {};
    const count = Math.max(2, Number(conf.count) || 6);
    const fps = Math.max(1, Number(conf.fps) || 6);
    const url = (n) => '/vendor/avatar-frames/' + encodeURIComponent(item.dir)
      + '/assets/frame-' + n + '.webp';
    img.src = url(1);
    host.appendChild(img);
    const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    let index = 1, timer = 0;
    if (!(reduced && reduced.matches)) {
      timer = window.setInterval(() => {
        index = (index % count) + 1;
        img.src = url(index);
      }, 1000 / fps);
    }
    const controller = { destroy() { if (timer) window.clearInterval(timer); img.remove(); } };
    this.paintedFrames.set(host, controller);
    return controller;
  },


  /** 叶片类框（秋日树）：静态树 + 六片落叶。**原实现原样保留**，只换了方法名。 */
  mountLeafFrame(host, item) {
    if (this.paintedFrames.has(host)) return this.paintedFrames.get(host);
    const canvas = document.createElement('canvas');
    canvas.className = 'band-avatar-frame';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const base = '/vendor/avatar-frames/' + encodeURIComponent(item.dir) + '/assets/';
    const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const plans = [
      { x: .42, y: .38, end: .46, sway: .045, duration: 11.6, phase: .14, scale: .76, angle: -.6 },
      { x: .55, y: .25, end: .66, sway: .035, duration: 13.1, phase: .68, scale: .65, angle: .5 },
      { x: .37, y: .43, end: .40, sway: .04, duration: 10.4, phase: .43, scale: .73, angle: -.3 },
      { x: .62, y: .28, end: .73, sway: .027, duration: 14.2, phase: .83, scale: .61, angle: .8 },
      { x: .48, y: .35, end: .55, sway: .047, duration: 12.7, phase: .30, scale: .69, angle: -.9 },
      { x: .30, y: .44, end: .36, sway: .024, duration: 15, phase: .94, scale: .55, angle: .2 },
    ];
    const state = { tree: null, still: null, leaves: [] };
    let disposed = false, paused = false, visible = true, raf = 0, previous = null, time = 0;

    const compact = () => Math.max(0, host.getBoundingClientRect().width) < 56;

    function paint() {
      if (disposed || !state.tree || !canvas.width) return;
      const edge = canvas.width;
      ctx.setTransform(edge / 1254, 0, 0, edge / 1254, 0, 0);
      ctx.clearRect(0, 0, 1254, 1254);
      // 小头像只留静态树：一排树各自飘叶子既糊又费电，也符合“小尺寸简化框”的既定边界。
      if (compact()) {
        ctx.drawImage(state.tree, 0, 0, 1254, 1254);
        return;
      }
      if (reduced && reduced.matches) {
        if (state.still) ctx.drawImage(state.still, 0, 0, 1254, 1254);
        else ctx.drawImage(state.tree, 0, 0, 1254, 1254);
        return;
      }
      ctx.drawImage(state.tree, 0, 0, 1254, 1254);
      if (!state.still || state.leaves.length < 5) return;
      plans.forEach((plan, index) => {
        const leaf = state.leaves[index % state.leaves.length];
        const p = (time / plan.duration + plan.phase) % 1;
        const swing = Math.sin(p * Math.PI * 3.2 + index * 1.5);
        const x = (plan.x + (plan.end - plan.x) * p + swing * plan.sway * Math.sin(Math.PI * p)) * 1254;
        const y = (plan.y + (.887 - plan.y) * (1 - Math.pow(1 - p, 1.22))) * 1254;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(plan.angle + swing * .52 + p * Math.PI * (index % 2 ? .5 : -.6));
        ctx.scale(plan.scale * (.42 + .58 * Math.abs(Math.cos(p * Math.PI * 2.2 + index))), plan.scale);
        ctx.globalAlpha = Math.min(1, p / .065) * Math.min(1, (1 - p) / .09);
        ctx.drawImage(leaf, -leaf.naturalWidth / 2, -leaf.naturalHeight / 2);
        ctx.restore();
      });
    }

    function active() {
      return !disposed && visible && !document.hidden && !paused && !compact()
        && item.animated === true && !!state.still && state.leaves.length >= 5
        && !(reduced && reduced.matches);
    }

    function tick(now) {
      raf = 0;
      if (!host.isConnected || !active()) { previous = null; return; }
      if (previous !== null) time += Math.min((now - previous) / 1000, .08);
      previous = now;
      paint();
      raf = requestAnimationFrame(tick);
    }

    function update() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; previous = null;
      paint();
      if (active()) raf = requestAnimationFrame(tick);
    }

    function resize() {
      const width = Math.max(1, Math.round(host.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2)));
      if (canvas.width !== width || canvas.height !== width) {
        canvas.width = width;
        canvas.height = width;
      }
      paint();
    }

    const load = (file) => this.frameImage(base + file);
    const controller = {
      ready: null,
      setPaused(value) { paused = Boolean(value); update(); },
      destroy() {
        disposed = true;
        if (raf) cancelAnimationFrame(raf);
        if (resizeObserver) resizeObserver.disconnect();
        if (intersection) intersection.disconnect();
        if (reduced && reduced.removeEventListener) reduced.removeEventListener('change', update);
        document.removeEventListener('visibilitychange', update);
        canvas.remove();
        BAND.paintedFrames.delete(host);
      },
    };
    const resizeObserver = window.ResizeObserver ? new ResizeObserver(() => { resize(); if (!compact()) ensureFull(); }) : null;
    const intersection = window.IntersectionObserver
      ? new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; update(); })
      : null;
    if (resizeObserver) resizeObserver.observe(host);
    if (intersection) intersection.observe(host);
    if (reduced && reduced.addEventListener) reduced.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);

    const ensureFull = () => {
      if (state.still && state.leaves.length >= 5) return Promise.resolve();
      return Promise.all([load('still.webp'), load('leaf-1.webp'), load('leaf-2.webp'),
        load('leaf-3.webp'), load('leaf-4.webp'), load('leaf-5.webp')])
        .then(([still, ...leaves]) => {
          if (disposed) return;
          state.still = still;
          state.leaves = leaves;
          update();
        })
        .catch(() => { /* 素材失败只撤装饰：保留已经画出的树 / 头像 */ });
    };

    this.paintedFrames.set(host, controller);
    controller.ready = load('tree.webp')
      .then((tree) => {
        if (disposed) return;
        state.tree = tree;
        resize();
        if (!compact()) return ensureFull();
      })
      .catch(() => {
        // 树都加载失败：整个装饰撤掉，原头像保持不变。
        if (!disposed) controller.destroy();
      });
    return controller;
  },

  /**
   * 雪花类框（docs/14 §14.6.4「初雪框」）：全区域覆盖、**极小**的白点与六角雪花斜着飘，
   * 每次挂载播一遍「出现 → 飘落 → 消失」，播完就停 RAF（不常驻）。
   * <p>
   * 参数都写在清单条目的 `snow` 里，缺省值可直接用：
   * `density`（82px 画布上的基准粒子数）、`duration`（秒）、`angle`（斜角，度）、`repeat`。
   * <p>
   * 边界沿用秋日树：宿主 < 56px 或 `prefers-reduced-motion` 时只画静帧、不跑 RAF；
   * 粒子一律 ≤ 2 CSS px、不透明度 ≤ 0.45 —— 「像玻璃上的雪」，不压脸。
   */
  mountSnowFrame(host, item) {
    if (this.paintedFrames.has(host)) return this.paintedFrames.get(host);
    const canvas = document.createElement('canvas');
    canvas.className = 'band-avatar-frame';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const base = '/vendor/avatar-frames/' + encodeURIComponent(item.dir) + '/assets/';
    const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const conf = Object.assign({ density: 180, duration: 7, angle: 21, size: 0.8, loop: true }, item.snow || {});
    const duration = Math.max(2, Number(conf.duration) || 7);
    const tilt = ((Number(conf.angle) || 21) * Math.PI) / 180;
    const state = { still: null };
    const flakes = [];
    let disposed = false, paused = false, visible = true, raf = 0, previous = null, elapsed = 0;
    let seededWidth = 0;

    const compact = () => Math.max(0, host.getBoundingClientRect().width) < 56;
    const cssWidth = () => Math.max(1, canvas.getBoundingClientRect().width || 1);

    function seed(width) {
      flakes.length = 0;
      const sizeK = Math.max(0.4, Math.min(2, Number(conf.size) || 1));
      // `density` = 每 100px 画布的基准粒子数，按面积缩放。
      // 上限只防超大画布，不按头像尺寸分级（用户要求全局同密度）。
      const cap = 420;   // 2026-12-10：不再给 <64px 画布限 26 颗，全局密度与个人页一致
      const n = Math.max(12, Math.min(cap, Math.round(conf.density * Math.pow(width / 100, 2))));
      for (let i = 0; i < n; i++) {
        const dot = Math.random() < 0.68;                       // 六成白点、四成六角雪花
        const speed = (dot ? 10 : 8) + Math.random() * 9;       // CSS px/秒：慢，雪才像雪
        flakes.push({
          dot,
          // 归一化出生点（0~1）：paint 时按"框内循环"换算，密度才在任何时刻都均匀。
          fx: Math.random(),
          fy: Math.random(),
          vx: Math.sin(tilt) * speed,
          vy: Math.cos(tilt) * speed,
          r: (dot ? 0.6 + Math.random() * 0.5 : 1.0 + Math.random() * 1.0) * sizeK,
          a: 0.22 + Math.random() * 0.3,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 1.1,
          sway: 1.5 + Math.random() * 4,
          phase: Math.random() * Math.PI * 2,
          dir: Math.atan2(Math.cos(tilt) * speed, Math.sin(tilt) * speed),
        });
      }
      seededWidth = width;
    }

    /** 淡入 0.8s；`loop: false` 时末尾再淡出 1.6s（「出现 → 消失」那一版）。 */
    function fade(t) {
      const grow = Math.min(1, t / 0.8);
      if (conf.loop !== false) return grow;          // 持续循环：进场淡入之后不再消失
      const tail = t <= duration - 1.6 ? 1 : Math.max(0, 1 - (t - (duration - 1.6)) / 1.6);
      return grow * tail;
    }

    function paint(t) {
      if (disposed || !canvas.width) return;
      const width = cssWidth();
      const scale = canvas.width / width;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.clearRect(0, 0, width, width);
      // 只有「减少动态效果」用静帧；小头像照样飘雪（用户 2026-12-04：不区别对待）。
      if (state.still && reduced && reduced.matches) {
        ctx.drawImage(state.still, 0, 0, width, width);
        return;
      }
      const alpha = fade(t);
      if (alpha <= 0.001) return;
      // 只飘在「头像框内」：按宿主形状裁剪。
      // 换算依据 band.css：canvas 宽 = 宿主 128.205%，left = -24.359%、top = -23.077%
      // ⇒ 画布坐标里宿主左边 0.19C、上边 0.18C、边长 0.78C（**不是** 0.2436/0.5128，
      //   那是把宿主百分比直接乘画布宽，会把雪缩成中间一小团）。
      const boxX = width * 0.19;
      const boxY = width * 0.18;
      const side = width * 0.78;
      const radius = hostRadius(host, side / 2);
      ctx.save();
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') ctx.roundRect(boxX, boxY, side, side, radius);
      else ctx.rect(boxX, boxY, side, side);
      ctx.clip();
      // 两遍绘制：第一遍冷色描边打底，第二遍白色本体。
      // 为什么必须打底：预置头像多是浅色，纯白粒子在浅底上直接消失（实测 t=2.5s 只剩几个像素）。
      // 循环点放在裁剪区外 8px：出框的粒子从另一侧回来，看不见跳变，任何时刻密度都均匀。
      const wrap = (v, m) => ((v % m) + m) % m;
      const span = side + 16;
      for (let pass = 0; pass < 2; pass++) {
        const halo = pass === 0;
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i];
          const x = boxX - 8 + wrap(f.fx * side + f.vx * t, span);
          const y = boxY - 8 + wrap(f.fy * side + f.vy * t, span);
          const color = halo
            ? 'rgba(58,84,112,' + (Math.min(0.4, f.a * 0.6) * alpha).toFixed(3) + ')'
            : 'rgba(255,255,255,' + (Math.min(1, f.a * 2.6) * alpha).toFixed(3) + ')';
          ctx.fillStyle = color;
          ctx.strokeStyle = color;
          if (f.dot) {
            // 斜向短划（不是圆点）：粒子带着运动方向，密起来才有参考图那种"雪线"质感。
            const len = f.r * 0.75 + (halo ? 0.45 : 0.3);
            const dx = Math.cos(f.dir) * len;
            const dy = Math.sin(f.dir) * len;
            ctx.lineWidth = f.r * 1.05 + (halo ? 0.55 : 0);
            ctx.beginPath();
            ctx.moveTo(x - dx, y - dy);
            ctx.lineTo(x + dx, y + dy);
            ctx.stroke();
            continue;
          }
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(f.rot + t * f.spin);
          ctx.lineWidth = Math.max(0.3, f.r * 0.42) + (halo ? 0.55 : 0);
          ctx.lineCap = 'round';
          for (let k = 0; k < 3; k++) {
            const a = (k * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * -f.r, Math.sin(a) * -f.r);
            ctx.lineTo(Math.cos(a) * f.r, Math.sin(a) * f.r);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
      ctx.restore();   // 解除形状裁剪
    }

    /** 宿主自己的圆角（圆形头像就是边长一半）；读不到或写成百分比就按圆形兜底。 */
    function hostRadius(el, fallback) {
      try {
        const raw = (getComputedStyle(el).borderTopLeftRadius || '');
        if (raw.indexOf('%') >= 0) return fallback;
        const value = parseFloat(raw);
        return Number.isFinite(value) && value > 0 ? Math.min(value, fallback) : fallback;
      } catch (e) {
        return fallback;
      }
    }

    function active() {
      return !disposed && visible && !document.hidden && !paused
        && item.animated === true && !(reduced && reduced.matches);
    }

    function tick(now) {
      raf = 0;
      if (!host.isConnected || !active()) { previous = null; return; }
      if (previous !== null) elapsed += Math.min((now - previous) / 1000, 0.08);
      previous = now;
      paint(elapsed);
      if (conf.loop === false && elapsed >= duration) {
        // 非循环：用终点时刻重画一次 = 清空，别留半透明的残帧，然后停 RAF。
        paint(duration);
        previous = null;
        return;
      }
      raf = requestAnimationFrame(tick);
    }

    function update() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0; previous = null;
      paint(elapsed);
      if (active() && (conf.loop !== false || elapsed < duration)) raf = requestAnimationFrame(tick);
    }

    function resize() {
      const width = Math.max(1, Math.round(host.getBoundingClientRect().width * Math.min(devicePixelRatio || 1, 2)));
      if (canvas.width !== width || canvas.height !== width) {
        canvas.width = width;
        canvas.height = width;
      }
      const css = cssWidth();
      if (!seededWidth || Math.abs(css - seededWidth) > css * 0.2) seed(css);
      paint(elapsed);
    }

    const load = (file) => this.frameImage(base + file);
    const controller = {
      ready: null,
      setPaused(value) { paused = Boolean(value); update(); },
      destroy() {
        disposed = true;
        if (raf) cancelAnimationFrame(raf);
        if (resizeObserver) resizeObserver.disconnect();
        if (intersection) intersection.disconnect();
        if (reduced && reduced.removeEventListener) reduced.removeEventListener('change', update);
        document.removeEventListener('visibilitychange', update);
        canvas.remove();
        BAND.paintedFrames.delete(host);
      },
    };
    const resizeObserver = window.ResizeObserver ? new ResizeObserver(resize) : null;
    const intersection = window.IntersectionObserver
      ? new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; update(); })
      : null;
    if (resizeObserver) resizeObserver.observe(host);
    if (intersection) intersection.observe(host);
    if (reduced && reduced.addEventListener) reduced.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);

    this.paintedFrames.set(host, controller);
    controller.ready = load('still.webp')
      .then((still) => {
        if (disposed) return;
        state.still = still;
        resize();
        update();
      })
      .catch(() => {
        // 静帧拿不到不撤动画：大尺寸照样飘；只有小头像是空框。
      });
    return controller;
  },

  butterflyAssets: null,

  /** 「蝶与星」共享离屏贴图（全站只初始化一次，所有头像实例共用）。 */
  starButterflyAssets() {
    if (this.butterflyAssets) return this.butterflyAssets;
    const wingW = 104, wingH = 136;

    function traceUpperWing(g) {
      g.beginPath();
      g.moveTo(wingW - 3, 58);
      g.bezierCurveTo(wingW - 12, 32, 46, 6, 16, 18);
      g.bezierCurveTo(4, 24, 6, 42, 16, 52);
      g.bezierCurveTo(28, 63, 62, 68, wingW - 3, 66);
      g.closePath();
    }

    function traceLowerWing(g) {
      g.beginPath();
      g.moveTo(wingW - 3, 64);
      g.bezierCurveTo(wingW - 22, 68, 26, 70, 22, 88);
      g.bezierCurveTo(18, 106, 46, 122, 66, 114);
      g.bezierCurveTo(84, 107, wingW - 10, 92, wingW - 3, 81);
      g.closePath();
    }

    function makeWingCanvas(isShadow) {
      const c = document.createElement('canvas');
      c.width = wingW;
      c.height = wingH;
      const g = c.getContext('2d');
      if (isShadow) {
        g.filter = 'blur(6px)';
        g.fillStyle = 'rgba(68, 84, 116, 0.28)';
        traceLowerWing(g);
        g.fill();
        traceUpperWing(g);
        g.fill();
        return c;
      }

      const lowerGrad = g.createRadialGradient(wingW - 14, 78, 4, wingW - 42, 92, 62);
      lowerGrad.addColorStop(0.0, 'rgba(255, 252, 246, 0.96)');
      lowerGrad.addColorStop(0.52, 'rgba(236, 244, 255, 0.80)');
      lowerGrad.addColorStop(0.86, 'rgba(218, 231, 250, 0.66)');
      lowerGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.82)');
      g.shadowColor = 'rgba(255, 255, 255, 0.65)';
      g.shadowBlur = 3;
      g.fillStyle = lowerGrad;
      traceLowerWing(g);
      g.fill();

      g.save();
      traceLowerWing(g);
      g.clip();
      const lowerCell = g.createRadialGradient(54, 92, 2, 54, 92, 26);
      lowerCell.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
      lowerCell.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = lowerCell;
      g.fillRect(0, 60, wingW, 70);
      g.strokeStyle = 'rgba(155, 176, 212, 0.28)';
      g.lineWidth = 3.2;
      traceLowerWing(g);
      g.stroke();
      g.restore();

      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      g.lineWidth = 1.4;
      traceLowerWing(g);
      g.stroke();

      g.strokeStyle = 'rgba(182, 202, 234, 0.34)';
      g.lineWidth = 0.85;
      g.beginPath();
      g.moveTo(wingW - 5, 70);
      g.quadraticCurveTo(56, 86, 34, 98);
      g.moveTo(wingW - 6, 75);
      g.quadraticCurveTo(64, 95, 56, 110);
      g.stroke();

      g.save();
      traceLowerWing(g);
      g.clip();
      g.shadowColor = 'rgba(108, 126, 160, 0.28)';
      g.shadowBlur = 7;
      g.shadowOffsetY = 3.5;
      g.fillStyle = 'rgba(255, 255, 255, 0.01)';
      traceUpperWing(g);
      g.fill();
      g.restore();

      const upperGrad = g.createRadialGradient(wingW - 10, 54, 6, wingW - 44, 42, 84);
      upperGrad.addColorStop(0.0, 'rgba(255, 251, 243, 0.98)');
      upperGrad.addColorStop(0.42, 'rgba(245, 250, 255, 0.86)');
      upperGrad.addColorStop(0.78, 'rgba(224, 237, 253, 0.68)');
      upperGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.88)');
      g.shadowColor = 'rgba(255, 255, 255, 0.85)';
      g.shadowBlur = 4;
      g.fillStyle = upperGrad;
      traceUpperWing(g);
      g.fill();

      g.save();
      traceUpperWing(g);
      g.clip();
      const upperCell = g.createRadialGradient(42, 36, 3, 42, 36, 32);
      upperCell.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
      upperCell.addColorStop(1, 'rgba(255, 255, 255, 0)');
      g.fillStyle = upperCell;
      g.fillRect(0, 0, wingW, 75);
      g.strokeStyle = 'rgba(155, 178, 214, 0.30)';
      g.lineWidth = 3.6;
      traceUpperWing(g);
      g.stroke();
      const rootAo = g.createRadialGradient(wingW - 2, 60, 1, wingW - 2, 60, 22);
      rootAo.addColorStop(0, 'rgba(130, 148, 182, 0.24)');
      rootAo.addColorStop(1, 'rgba(130, 148, 182, 0)');
      g.fillStyle = rootAo;
      g.fillRect(wingW - 26, 36, 26, 44);
      g.restore();

      g.shadowBlur = 0;
      g.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      g.lineWidth = 1.6;
      traceUpperWing(g);
      g.stroke();

      g.strokeStyle = 'rgba(255, 255, 255, 0.98)';
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(wingW - 4, 57);
      g.bezierCurveTo(wingW - 14, 34, 48, 10, 19, 19);
      g.stroke();

      g.strokeStyle = 'rgba(186, 206, 236, 0.34)';
      g.lineWidth = 0.85;
      g.beginPath();
      g.moveTo(wingW - 6, 58);
      g.quadraticCurveTo(52, 42, 22, 34);
      g.moveTo(wingW - 8, 54);
      g.quadraticCurveTo(54, 30, 32, 20);
      g.moveTo(wingW - 6, 61);
      g.quadraticCurveTo(58, 54, 34, 52);
      g.stroke();
      return c;
    }

    function makeBodyCanvas() {
      const c = document.createElement('canvas');
      c.width = 40;
      c.height = 68;
      const g = c.getContext('2d');
      const cx = 20;
      g.strokeStyle = 'rgba(174, 194, 228, 0.90)';
      g.lineWidth = 1.25;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(cx - 1.2, 22);
      g.quadraticCurveTo(cx - 7, 10, cx - 12.5, 7);
      g.moveTo(cx + 1.2, 22);
      g.quadraticCurveTo(cx + 7, 10, cx + 12.5, 7);
      g.stroke();
      g.fillStyle = 'rgba(255, 255, 255, 0.95)';
      g.beginPath();
      g.arc(cx - 12.5, 7, 1.4, 0, Math.PI * 2);
      g.arc(cx + 12.5, 7, 1.4, 0, Math.PI * 2);
      g.fill();
      const bodyGrad = g.createLinearGradient(cx - 4, 20, cx + 4, 54);
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      bodyGrad.addColorStop(0.65, 'rgba(236, 243, 255, 0.95)');
      bodyGrad.addColorStop(1, 'rgba(182, 198, 226, 0.92)');
      g.fillStyle = bodyGrad;
      g.beginPath();
      g.ellipse(cx, 42, 2.5, 11.5, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(cx, 28.5, 3.6, 6.2, 0, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(cx, 21.8, 2.7, 0, Math.PI * 2);
      g.fill();
      return c;
    }

    function makeHalo(isDark) {
      const c = document.createElement('canvas');
      c.width = 1000;
      c.height = 1000;
      const g = c.getContext('2d');
      const cx = 500, cy = 500, r = 329;
      if (isDark) {
        const outerGlow = g.createRadialGradient(cx, cy, r * 0.95, cx, cy, r * 1.28);
        outerGlow.addColorStop(0.0, 'rgba(198, 222, 255, 0.42)');
        outerGlow.addColorStop(0.35, 'rgba(176, 206, 250, 0.18)');
        outerGlow.addColorStop(1.0, 'rgba(176, 206, 250, 0)');
        g.fillStyle = outerGlow;
        g.beginPath();
        g.arc(cx, cy, r * 1.29, 0, Math.PI * 2);
        g.arc(cx, cy, r * 0.94, 0, Math.PI * 2, true);
        g.fill();
      } else {
        const outerFog = g.createRadialGradient(cx, cy, r * 0.94, cx, cy, r * 1.28);
        outerFog.addColorStop(0.0, 'rgba(138, 164, 206, 0.30)');
        outerFog.addColorStop(0.28, 'rgba(205, 222, 246, 0.45)');
        outerFog.addColorStop(0.65, 'rgba(182, 204, 238, 0.16)');
        outerFog.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
        g.fillStyle = outerFog;
        g.beginPath();
        g.arc(cx, cy, r * 1.29, 0, Math.PI * 2);
        g.arc(cx, cy, r * 0.92, 0, Math.PI * 2, true);
        g.fill();
      }
      const innerGlow = g.createRadialGradient(cx, cy, r * 0.78, cx, cy, r * 1.02);
      innerGlow.addColorStop(0, 'rgba(255, 255, 255, 0)');
      innerGlow.addColorStop(0.70, 'rgba(235, 244, 255, 0.30)');
      innerGlow.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
      g.fillStyle = innerGlow;
      g.beginPath();
      g.arc(cx, cy, r * 1.01, 0, Math.PI * 2);
      g.arc(cx, cy, r * 0.78, 0, Math.PI * 2, true);
      g.fill();
      if (!isDark) {
        g.strokeStyle = 'rgba(164, 184, 218, 0.58)';
        g.lineWidth = 2.0;
        g.beginPath();
        g.arc(cx, cy, r + 4.2, 0, Math.PI * 2);
        g.stroke();
      }
      g.strokeStyle = 'rgba(255, 255, 255, 0.96)';
      g.lineWidth = 7;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = 'rgba(235, 245, 255, 0.75)';
      g.lineWidth = 1.6;
      g.beginPath();
      g.arc(cx, cy, r - 7.5, 0, Math.PI * 2);
      g.stroke();
      return c;
    }

    const arcCanvas = document.createElement('canvas');
    arcCanvas.width = 1000;
    arcCanvas.height = 1000;
    const ag = arcCanvas.getContext('2d');
    ag.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const start = i * Math.PI + 0.2;
      const grad = ag.createLinearGradient(
        500 + Math.cos(start) * 331, 500 + Math.sin(start) * 331,
        500 + Math.cos(start + 1.15) * 331, 500 + Math.sin(start + 1.15) * 331
      );
      grad.addColorStop(0, 'rgba(170, 202, 248, 0)');
      grad.addColorStop(0.35, 'rgba(176, 206, 250, 0.65)');
      grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.96)');
      grad.addColorStop(0.65, 'rgba(176, 206, 250, 0.65)');
      grad.addColorStop(1, 'rgba(170, 202, 248, 0)');
      ag.strokeStyle = grad;
      ag.lineWidth = 9;
      ag.beginPath();
      ag.arc(500, 500, 331, start, start + 1.15);
      ag.stroke();
    }

    const ribbonCanvas = document.createElement('canvas');
    ribbonCanvas.width = 1000;
    ribbonCanvas.height = 1000;
    const rg = ribbonCanvas.getContext('2d');
    rg.lineCap = 'round';
    [
      { r: 356, start: 0.3, len: 1.4, w: 1.8 },
      { r: 356, start: 3.4, len: 1.2, w: 1.8 },
      { r: 378, start: 1.9, len: 0.95, w: 1.3 },
      { r: 378, start: 5.0, len: 0.85, w: 1.3 },
    ].forEach((tr) => {
      const grad = rg.createLinearGradient(
        500 + Math.cos(tr.start) * tr.r, 500 + Math.sin(tr.start) * tr.r,
        500 + Math.cos(tr.start + tr.len) * tr.r, 500 + Math.sin(tr.start + tr.len) * tr.r
      );
      grad.addColorStop(0, 'rgba(172, 198, 240, 0)');
      grad.addColorStop(0.5, 'rgba(165, 194, 238, 0.62)');
      grad.addColorStop(1, 'rgba(172, 198, 240, 0)');
      rg.strokeStyle = grad;
      rg.lineWidth = tr.w;
      rg.beginPath();
      rg.arc(500, 500, tr.r, tr.start, tr.start + tr.len);
      rg.stroke();
    });

    const starSprite = document.createElement('canvas');
    starSprite.width = 48;
    starSprite.height = 48;
    const sg = starSprite.getContext('2d');
    const starHalo = sg.createRadialGradient(24, 24, 1, 24, 24, 22);
    starHalo.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    starHalo.addColorStop(0.32, 'rgba(175, 205, 248, 0.65)');
    starHalo.addColorStop(1, 'rgba(175, 205, 248, 0)');
    sg.fillStyle = starHalo;
    sg.beginPath();
    sg.arc(24, 24, 22, 0, Math.PI * 2);
    sg.fill();
    sg.fillStyle = '#ffffff';
    sg.strokeStyle = 'rgba(165, 195, 240, 0.55)';
    sg.lineWidth = 1;
    sg.beginPath();
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2;
      sg.lineTo(24 + Math.cos(ang) * 18, 24 + Math.sin(ang) * 18);
      sg.lineTo(24 + Math.cos(ang + Math.PI / 4) * 3.8, 24 + Math.sin(ang + Math.PI / 4) * 3.8);
    }
    sg.closePath();
    sg.fill();
    sg.stroke();

    const bokehSprite = document.createElement('canvas');
    bokehSprite.width = 48;
    bokehSprite.height = 48;
    const bg = bokehSprite.getContext('2d');
    const bGrad = bg.createRadialGradient(24, 24, 2, 24, 24, 22);
    bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
    bGrad.addColorStop(0.55, 'rgba(190, 214, 250, 0.42)');
    bGrad.addColorStop(0.85, 'rgba(172, 200, 244, 0.18)');
    bGrad.addColorStop(1, 'rgba(172, 200, 244, 0)');
    bg.fillStyle = bGrad;
    bg.beginPath();
    bg.arc(24, 24, 22, 0, Math.PI * 2);
    bg.fill();

    this.butterflyAssets = {
      wing: makeWingCanvas(false),
      wingShadow: makeWingCanvas(true),
      body: makeBodyCanvas(),
      haloLight: makeHalo(false),
      haloDark: makeHalo(true),
      lightArc: arcCanvas,
      ribbon: ribbonCanvas,
      starSprite,
      bokehSprite,
    };
    return this.butterflyAssets;
  },

  /** 挂「蝶与星」Canvas 头像框（docs/14 §14.6.4「『蝶与星』头像框」，#270）。 */
  mountStarButterflyFrame(host, item) {
    const assets = this.starButterflyAssets();
    const canvas = document.createElement('canvas');
    canvas.className = 'band-avatar-frame band-avatar-frame--center';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const isDark = () => document.documentElement.dataset.theme === 'dark';

    const butterflies = [
      { angle: -2.84, radius: 332, scale: 0.96, rot: -0.44, tilt: 0.36, flapHz: 1.6, phase: 0.2, wingPhase: 0.2, driftAmp: 2, perched: true, wander: false },
      { angle: -0.62, radius: 362, scale: 0.66, rot: 0.68, tilt: -0.28, flapHz: 1.85, phase: 2.1, wingPhase: 2.1, driftAmp: 12, perched: false, wander: false },
      { angle: -0.22, radius: 408, scale: 0.44, rot: 0.95, tilt: -0.24, flapHz: 2.25, phase: 1.4, wingPhase: 1.4, driftAmp: 9, perched: false, wander: true, arcSpeed: 0.20 },
      { angle: 0.64, radius: 342, scale: 0.60, rot: 2.08, tilt: 0.24, flapHz: 1.72, phase: 3.7, wingPhase: 3.7, driftAmp: 10, perched: false, wander: false },
      { angle: 1.38, radius: 266, scale: 0.36, rot: -0.22, tilt: -0.22, flapHz: 2.40, phase: 5.1, wingPhase: 5.1, driftAmp: 7, perched: false, wander: true, arcSpeed: -0.15 },
    ];
    const sparkles = Array.from({ length: 18 }, (_, i) => {
      const inner = i % 3 === 0;
      return {
        angle: (i / 18) * Math.PI * 2 + (i % 4) * 0.16,
        radius: inner ? (284 + (i * 11) % 34) : (338 + (i * 29) % 58),
        size: inner ? (18 + (i % 3) * 5) : (22 + (i % 4) * 6),
        phase: i * 0.82,
        speed: 1.2 + (i % 5) * 0.32,
        star: i % 2 === 0 || inner,
      };
    });
    const bokehs = Array.from({ length: 6 }, (_, i) => ({
      angle: (i / 6) * Math.PI * 2 + 0.4,
      radius: 344 + (i % 2) * 32,
      size: 30 + (i % 3) * 10,
      phase: i * 1.15,
      speed: 0.75 + (i % 3) * 0.2,
    }));
    const dustPool = Array.from({ length: 14 }, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0.65, size: 2.4 }));

    let disposed = false, paused = false, visible = true, raf = 0, previous = null, elapsed = 0;
    let intro = 1;
    let exciteGoal = 0, excite = 0, ripple = 0, dustCooldown = 0;

    function organicFlap(b, t, boost) {
      const raw = 0.5 + 0.5 * Math.cos(b.wingPhase * Math.PI * 2);
      const burst = 0.5 + 0.5 * Math.sin(t * 0.7 + b.phase);
      const shaped = Math.pow(raw, 0.72);
      const activeFlap = 0.28 + 0.72 * (shaped * (0.75 + 0.25 * burst));
      if (b.perched) {
        const cycle = (t * 0.25 + b.phase) % 1;
        const idleFlap = cycle < 0.26
          ? 0.82 - 0.44 * Math.sin((cycle / 0.26) * Math.PI * 2)
          : 0.82 + 0.05 * Math.sin(t * 2.2);
        return idleFlap + (activeFlap - idleFlap) * Math.min(1, boost * 1.4);
      }
      return activeFlap;
    }

    function butterflyPos(b, t, introEase) {
      let angle = b.angle, lifeAlpha = 1, zScale = 1;
      if (b.wander) {
        const cycle = (t * 0.14 + b.phase * 0.15) % 1;
        angle += Math.sin(cycle * Math.PI * 2) * b.arcSpeed;
        const arcWave = Math.sin(cycle * Math.PI);
        lifeAlpha = Math.min(1, arcWave * 1.55);
        zScale = 0.86 + 0.24 * arcWave;
      }
      const introOffset = (1 - introEase) * 26;
      const radius = b.radius + excite * (b.perched ? 10 : 26) + introOffset;
      const bobX = Math.sin(t * 0.9 + b.phase) * b.driftAmp;
      const bobY = Math.cos(t * 1.15 + b.phase) * b.driftAmp;
      return {
        x: 500 + Math.cos(angle) * radius + bobX,
        y: 500 + Math.sin(angle) * radius + bobY,
        lifeAlpha: lifeAlpha * introEase,
        zScale: zScale * (0.86 + 0.14 * introEase),
      };
    }

    function paint() {
      if (disposed || !canvas.width) return;
      const edge = canvas.width;
      ctx.setTransform(edge / 1000, 0, 0, edge / 1000, 0, 0);
      ctx.clearRect(0, 0, 1000, 1000);
      const isReduce = !!(reduced && reduced.matches);
      const introEase = isReduce ? 1 : 1 - Math.pow(1 - intro, 3);
      const t = isReduce ? 0 : elapsed;

      ctx.save();
      ctx.globalAlpha = (0.92 + 0.08 * Math.sin(t * 1.1)) * introEase;
      if (!isDark() && edge < 110) {
        ctx.strokeStyle = 'rgba(110, 140, 188, 0.55)';
        ctx.lineWidth = Math.max(18, 1000 / edge * 1.1);
        ctx.beginPath();
        ctx.arc(500, 500, 330, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.drawImage(isDark() ? assets.haloDark : assets.haloLight, 0, 0, 1000, 1000);
      ctx.restore();

      ctx.save();
      ctx.translate(500, 500);
      ctx.rotate(-t * 0.16);
      ctx.globalAlpha = (0.62 + 0.22 * Math.sin(t * 0.9)) * introEase;
      ctx.drawImage(assets.ribbon, -500, -500, 1000, 1000);
      ctx.restore();

      if (ripple > 0 && ripple < 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(175, 206, 250, ' + ((1 - ripple) * 0.78) + ')';
        ctx.lineWidth = 6 * (1 - ripple * 0.55);
        ctx.beginPath();
        ctx.arc(500, 500, 329 + ripple * 96, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(500, 500);
      ctx.rotate(t * 0.36);
      ctx.globalAlpha = (0.72 + 0.22 * Math.sin(t * 1.5)) * introEase;
      ctx.drawImage(assets.lightArc, -500, -500, 1000, 1000);
      ctx.restore();

      bokehs.forEach((bk) => {
        const pulse = 0.5 + 0.5 * Math.sin(t * bk.speed + bk.phase);
        const a = bk.angle + Math.sin(t * 0.2 + bk.phase) * 0.06;
        const sz = bk.size * (0.88 + 0.24 * pulse);
        ctx.save();
        ctx.globalAlpha = (0.28 + 0.42 * pulse) * introEase;
        ctx.drawImage(assets.bokehSprite, 500 + Math.cos(a) * bk.radius - sz / 2, 500 + Math.sin(a) * bk.radius - sz / 2, sz, sz);
        ctx.restore();
      });

      dustPool.forEach((d) => {
        if (!d.active) return;
        const k = 1 - d.age / d.life;
        ctx.save();
        ctx.globalAlpha = k * 0.9;
        ctx.fillStyle = 'rgba(170, 202, 248, 0.72)';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size * (0.8 + 0.7 * k), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.size * 0.48 * k, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      sparkles.forEach((s) => {
        const pulse = Math.pow(0.5 + 0.5 * Math.sin(t * s.speed + s.phase), 2);
        const a = s.angle + Math.sin(t * 0.35 + s.phase) * 0.035;
        const sz = s.size * (0.75 + 0.35 * pulse);
        ctx.save();
        ctx.globalAlpha = (0.22 + 0.78 * pulse) * introEase;
        ctx.drawImage(s.star ? assets.starSprite : assets.bokehSprite, 500 + Math.cos(a) * s.radius - sz / 2, 500 + Math.sin(a) * s.radius - sz / 2, sz, sz);
        ctx.restore();
      });

      butterflies.forEach((b) => {
        const cur = butterflyPos(b, t, introEase);
        if (cur.lifeAlpha <= 0.02) return;
        const prev = butterflyPos(b, t - 0.05, introEase);
        const tangentLean = b.perched ? 0 : Math.max(-0.22, Math.min(0.22, ((cur.x - prev.x) * 0.12 - (cur.y - prev.y) * 0.06)));
        const flap = organicFlap(b, t, excite);
        const leftPersp = 1 - Math.max(0, b.tilt) * 0.45;
        const rightPersp = 1 - Math.max(0, -b.tilt) * 0.45;
        const sc = b.scale * cur.zScale;

        ctx.save();
        ctx.translate(cur.x, cur.y);
        ctx.rotate(b.rot + tangentLean + (b.perched ? 0 : Math.sin(t * 0.8 + b.phase) * 0.06));
        ctx.scale(sc, sc);
        ctx.globalAlpha = cur.lifeAlpha;

        if (!isDark()) {
          ctx.save();
          ctx.translate(6 + excite * 3, 10 + excite * 4);
          ctx.globalAlpha = cur.lifeAlpha * 0.85;
          ctx.save();
          ctx.scale(flap * leftPersp, 1);
          ctx.drawImage(assets.wingShadow, -assets.wingShadow.width, -assets.wingShadow.height * 0.52);
          ctx.restore();
          ctx.save();
          ctx.scale(-flap * rightPersp, 1);
          ctx.drawImage(assets.wingShadow, -assets.wingShadow.width, -assets.wingShadow.height * 0.52);
          ctx.restore();
          ctx.restore();
        }

        ctx.save();
        ctx.scale(flap * leftPersp, 1);
        ctx.drawImage(assets.wing, -assets.wing.width, -assets.wing.height * 0.52);
        ctx.restore();

        ctx.save();
        ctx.translate(0, b.tilt * 3);
        ctx.scale(-flap * rightPersp, 1);
        ctx.drawImage(assets.wing, -assets.wing.width, -assets.wing.height * 0.52);
        ctx.restore();

        ctx.drawImage(assets.body, -assets.body.width / 2, -32);
        ctx.restore();
      });
    }

    function active() {
      return !disposed && visible && !document.hidden && !paused
        && item.animated === true && !(reduced && reduced.matches);
    }

    function tick(now) {
      raf = 0;
      if (!host.isConnected || !active()) { previous = null; return; }
      if (previous !== null) {
        const dt = Math.min((now - previous) / 1000, 0.08);
        elapsed += dt;
        if (intro < 1) intro = Math.min(1, intro + dt * 1.85);
        exciteGoal = Math.max(0, exciteGoal - dt * 1.1);
        excite += (exciteGoal - excite) * Math.min(1, dt * 11);
        butterflies.forEach((b) => { b.wingPhase += dt * b.flapHz * (1 + excite * 1.35); });
        if (ripple > 0) {
          ripple += dt * 1.35;
          if (ripple >= 1) ripple = 0;
        }
        dustPool.forEach((d) => {
          if (!d.active) return;
          d.age += dt;
          if (d.age >= d.life) d.active = false;
          else { d.x += d.vx * dt; d.y += d.vy * dt; }
        });
        dustCooldown -= dt * (1 + excite * 2.5);
        if (dustCooldown <= 0) {
          dustCooldown = 0.14;
          const flyer = butterflies[1 + Math.floor(Math.random() * (butterflies.length - 1))];
          const pos = butterflyPos(flyer, elapsed, 1);
          if (pos.lifeAlpha > 0.35) {
            const slot = dustPool.find((d) => !d.active);
            if (slot) {
              slot.active = true;
              slot.x = pos.x + (Math.random() - 0.5) * 24;
              slot.y = pos.y + (Math.random() - 0.5) * 24;
              slot.vx = (Math.random() - 0.5) * 18;
              slot.vy = -8 - Math.random() * 14;
              slot.age = 0;
              slot.life = 0.58 + Math.random() * 0.3;
              slot.size = 2.2 + Math.random() * 1.6;
            }
          }
        }
      }
      previous = now;
      paint();
      raf = requestAnimationFrame(tick);
    }

    function update() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      previous = null;
      if (reduced && reduced.matches) intro = 1;
      paint();
      if (active()) raf = requestAnimationFrame(tick);
    }

    function resize() {
      const width = Math.max(1, Math.round(host.getBoundingClientRect().width * 1.52 * Math.min(devicePixelRatio || 1, 2)));
      if (canvas.width !== width || canvas.height !== width) {
        canvas.width = width;
        canvas.height = width;
      }
      paint();
    }

    function triggerExcite() {
      if (disposed || !active()) return;
      exciteGoal = 1.0;
      if (ripple === 0) ripple = 0.01;
      if (!raf) update();
    }

    host.addEventListener('mouseenter', triggerExcite);
    host.addEventListener('click', triggerExcite);

    const resizeObserver = window.ResizeObserver ? new ResizeObserver(resize) : null;
    const intersection = window.IntersectionObserver
      ? new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; update(); })
      : null;
    const themeObserver = window.MutationObserver
      ? new MutationObserver(() => paint())
      : null;
    if (resizeObserver) resizeObserver.observe(host);
    if (intersection) intersection.observe(host);
    if (themeObserver) themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (reduced && reduced.addEventListener) reduced.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);

    const controller = {
      ready: Promise.resolve(),
      setPaused(value) { paused = Boolean(value); update(); },
      destroy() {
        disposed = true;
        if (raf) cancelAnimationFrame(raf);
        host.removeEventListener('mouseenter', triggerExcite);
        host.removeEventListener('click', triggerExcite);
        if (resizeObserver) resizeObserver.disconnect();
        if (intersection) intersection.disconnect();
        if (themeObserver) themeObserver.disconnect();
        if (reduced && reduced.removeEventListener) reduced.removeEventListener('change', update);
        document.removeEventListener('visibilitychange', update);
        canvas.remove();
        BAND.paintedFrames.delete(host);
      },
    };
    this.paintedFrames.set(host, controller);
    resize();
    if (active()) raf = requestAnimationFrame(tick);
    return controller;
  },

  /** 是否减少动态效果。拿不到 `matchMedia`（很老的浏览器 / 无 DOM 的测试）就当 false。 */
  prefersReduced() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  },

  /** 条目实际该用的文件：动态条目在 reduce 下取静帧 `stillFile`，其余一律 `file`。 */
  avatarFile(item) {
    if (!item || !item.file) return null;
    return this.prefersReduced() && item.stillFile ? item.stillFile : item.file;
  },

  /** 偏好切换时把已画过的头像就地重画（**不重置任何表单草稿**）；监听只挂一次。 */
  watchAvatarMotion() {
    if (this.avatarMedia || !window.matchMedia) return;
    this.avatarMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => this.repaintAvatars();
    if (this.avatarMedia.addEventListener) this.avatarMedia.addEventListener('change', onChange);
    else if (this.avatarMedia.addListener) this.avatarMedia.addListener(onChange);
  },

  repaintAvatars() {
    this.cleanupFrames();
    for (const [el, member] of this.paintedAvatars) {
      if (!el.isConnected) { this.paintedAvatars.delete(el); continue; }
      delete el.__bandAvatarSig;
      this.paintAvatar(el, member);
    }
  },

  /**
   * 上传一个文件到统一文件接口（docs/08 §8.5）：**multipart，不能走 `api()` 的 JSON 封装**。
   * 返回 `{id, originalName, contentType, sizeBytes}`，拿 `id` 去挂到曲目附件 / 演出照片 / 录音上。
   */
  async uploadFile(file) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/files', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + this.token() },
      body: form,
    });
    const envelope = await res.json().catch(() => ({ code: 10003, message: 'HTTP ' + res.status }));
    if (envelope.code !== 0) {
      this.toast(envelope.message || ('错误码 ' + envelope.code));
      throw envelope;
    }
    return envelope.data;
  },

  /**
   * 取文件内容为 `Blob`。**绝不能用裸 `<a href="/api/files/{id}">`**——
   * 裸链接不带 `Authorization` 头，永远 401（导出 CSV 早就踩过同一个坑，见 admin-members.html）。
   * 失败**已 toast**（403 与其它分开说）并**抛出去**，由调用方决定怎么收场。
   */
  async fileBlob(fileId) {
    const res = await fetch('/api/files/' + fileId, {
      headers: { Authorization: 'Bearer ' + this.token() },
    });
    if (!res.ok) {
      this.toast(res.status === 403 ? '没有权限看这个文件' : '打不开这个文件（HTTP ' + res.status + '）');
      throw new Error('HTTP ' + res.status);
    }
    return res.blob();
  },

  /** 取文件内容为 `blob:` URL（`fileBlob` 的薄包装）。用完记得 `URL.revokeObjectURL`。 */
  async fileBlobUrl(fileId) {
    return URL.createObjectURL(await this.fileBlob(fileId));
  },

  /**
   * 取文件的**签名 URL**（手机端"打开 / 下载"谱子用）：`{ view, download, expiresAt }`。
   * ⚠️ **必须带 `Authorization` 头**——这条要鉴权（荣誉团员在这里就 403）；只有拿到的 `view` 那条
   * 才免头（票据即凭证）。返回的是**相对 URL**（`/api/files/{id}/view?t=…`），同源，直接给 `<a href>` 即可。
   * ⭐ 票据**按天分桶**（后端 `FileTicketService`）⇒ 同一天内 URL 一字不变 ⇒ 浏览器缓存生效，**反复打开不重复下载**。
   */
  async fileTicket(fileId) {
    const res = await fetch('/api/files/' + fileId + '/ticket', {
      headers: { Authorization: 'Bearer ' + this.token() },
    });
    const envelope = await res.json().catch(() => ({ code: 10003, message: 'HTTP ' + res.status }));
    if (envelope.code !== 0) {
      this.toast(envelope.message || ('错误码 ' + envelope.code));
      throw envelope;
    }
    return envelope.data;
  },

  /** 浏览器**不能内联渲染**的类型（PDF / PPT / Word…）—— 判据是"不是图片、也不是音频"。
      类型未知（空串）也算：宁可给签名链接，也别再退回会白屏的 `iframe`（见 `previewFile`）。 */
  nonInline(type) {
    return !/^(image|audio)\//.test(type || '');
  },

  /** 打开附件（谱子 / 音频；`piece-detail.html` 的「查看 / 试听」）。
      ⚠️ **手机与桌面走两条路**（`docs/08` §8.5，`#113`）——
      起因：手机上报"点了毫无反应"。根因 = 原来那句 `window.open(await fileBlobUrl(id))`：
      **`window.open` 在 `await` 之后才调用** ⇒ 那一刻**已经脱离用户手势** ⇒
      手机浏览器 / 弹窗拦截器**直接把它拦掉**（返回 `null`），而代码**不校验返回值** ⇒ **静默失败**。
      ⭐ **手机走页面内预览层**（完全绕开弹窗拦截，与公告 / 生日是同一族形态）；
      桌面仍开新标签，但**先把窗同步开出来**（还在手势里）再填内容，且**校验 `null`**。
      ⚠️ 这个 bug **在桌面上复现不出来**（桌面拦截宽松）——桌面测通 ≠ 修好，必须真机验。
      `name` / `type` 由调用方（`AttachmentView`）给：手机端要拿 `type` 判"能不能内联渲染"。 */
  async openFile(fileId, name, type) {
    if (this.isMobile()) {
      return this.previewFile(fileId, name, type);
    }
    // ⚠️ **同步**开窗：这一行必须在任何 `await` **之前**，否则又脱离了用户手势（就是原来那个 bug）。
    const w = window.open('', '_blank');
    if (!w) {
      this.toast('浏览器拦了新窗口——请允许本站的弹窗后重试');
      return;
    }
    try {
      w.location = await this.fileBlobUrl(fileId);
    } catch (e) {
      try { w.close(); } catch (err) { /* 关不掉就算了，里面只是个空白页 */ }
    }
  },

  /**
   * 页面内全屏预览层（手机端走它，`#113`）：
   * · **图片 / 音频** → 仍用 blob（`<img>` / `<audio>`，手机上本来就是好的）；
   * · **PDF 及其它不可内联渲染的类型** → **不再塞 `iframe`**，改给两个**真链接**（「打开」/「下载」），
   *   指向后端**签名 URL**（{@link fileTicket}）。
   * ⚠️ 为什么 PDF 必须换掉 blob（**2026-10-07 用户实报**）：安卓系浏览器（夸克 / 小米 / 微信）
   *   **没有内置 PDF 渲染器**，`<iframe src=blob:>` 一片空白、"在新标签打开"退路**点了也没反应**。
   *   签名 URL 是**普通同源 URL**，交给浏览器自己的下载器 / 查看器 —— 夸克、小米都可用。
   *   `#113` 的 blob 方案**从没在真机验过**，这次才暴露。
   * **完全绕开弹窗拦截**。关闭：关闭按钮 / `Esc` / 点遮罩；`prefers-reduced-motion` 不播入场。 */
  async previewFile(fileId, name, type) {
    let blob = null;
    if (!type) {                          // 老调用点 / 探针不带类型 ⇒ 先取 blob 探类型（此情形多一次下载）
      try { blob = await this.fileBlob(fileId); } catch (e) { return; }
      type = blob.type || '';
    }
    let url = null;
    let ticket = null;
    if (this.nonInline(type)) {
      try { ticket = await this.fileTicket(fileId); } catch (e) { return; }   // toast 已弹
    } else {
      if (!blob) {
        try { blob = await this.fileBlob(fileId); } catch (e) { return; }
      }
      url = URL.createObjectURL(blob);
    }
    const reduced = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mask = document.createElement('div');
    mask.className = 'fview' + (reduced ? '' : ' fview-in');
    mask.setAttribute('role', 'dialog');
    mask.setAttribute('aria-modal', 'true');
    mask.setAttribute('aria-label', '附件预览');
    const card = document.createElement('div');
    card.className = 'fview-card';
    const cls = document.createElement('button');
    cls.className = 'go go-ghost go-sm fview-cls';
    cls.type = 'button';
    cls.textContent = '关闭';
    const parts = [cls];
    let media = null;
    if (type.startsWith('image/')) {
      media = document.createElement('img');
      media.className = 'fview-img';
      media.alt = '';
      media.src = url;
      parts.push(media);
    } else if (type.startsWith('audio/')) {
      media = document.createElement('audio');
      media.className = 'fview-audio';
      media.controls = true;
      media.src = url;
      parts.push(media);
    } else {
      // PDF / PPT / Word / 类型未知：给**真链接** —— 浏览器自己去开 / 去存，不经过 blob。
      // 「打开」开新标签（真链接、落在用户手势里，不会被拦）；「下载」带 `download` + 服务端 attachment 双保险。
      if (name) {
        const title = document.createElement('div');
        title.className = 'fview-name';
        title.textContent = name;
        parts.push(title);
      }
      const openA = document.createElement('a');
      openA.className = 'go go-sm fview-dl';
      openA.href = ticket.view;
      openA.target = '_blank';
      openA.rel = 'noopener';
      openA.textContent = '打开';
      const dlA = document.createElement('a');
      dlA.className = 'go go-sm go-ghost fview-dl';
      dlA.href = ticket.download;
      dlA.download = name || '';
      dlA.textContent = '下载';
      const links = document.createElement('div');
      links.className = 'fview-links';
      links.append(openA, dlA);
      parts.push(links);
    }
    card.append(...parts);
    mask.appendChild(card);

    let closed = false;
    const shut = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      if (media && media.tagName === 'AUDIO') {   // 关掉预览层就把声音停掉，别让它在后台响
        try { media.pause(); } catch (e) { /* 无所谓 */ }
      }
      if (url) URL.revokeObjectURL(url);
      mask.remove();
    };
    function onKey(e) { if (e.key === 'Escape') shut(); }
    cls.addEventListener('click', shut);
    mask.addEventListener('click', (e) => { if (e.target === mask) shut(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(mask);
    cls.focus();
  }});





