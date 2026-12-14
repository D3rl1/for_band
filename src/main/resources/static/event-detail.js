'use strict';

/**
 * 活动详情共享模块（event-detail.html 独立页 与 events.html 同页 Substack 容器展开 共用，零重复逻辑）。
 */
window.BAND_EVENT_DETAIL = (() => {
  const STATUS_TEXT = { PRESENT: '出勤', PARTIAL: '遗憾离场', LEAVE: '请假', ABSENT: '缺勤' };

  function dateParts(v) {
    const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3];
    return { m: mo, d, w: '日一二三四五六'[new Date(y, mo - 1, d).getDay()] };
  }

  const hhmm = (v) => String(v || '').slice(0, 5);

  /** 为同页展开浮层生成与 event-detail.html 一致的结构（使用 data-ed 避免与宿主页现有 id 撞车）。 */
  function buildSheetMarkup(backLabel) {
    const label = backLabel || '返回主页';
    return `
      <div class="page-return-row">
        <button type="button" class="page-back" data-ed="back" aria-label="${label}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5"/><path d="m12 19-7-7 7-7"/></svg>
          <span>${label}</span>
        </button>
      </div>
      <div class="ed-stage" data-ed="stage">
        <section class="ed-hero" data-ed="hero" hidden>
          <div class="ed-date" aria-hidden="true">
            <span class="m" data-ed="hero-month">—</span>
            <span class="d" data-ed="hero-day">—</span>
            <span class="w" data-ed="hero-week"></span>
          </div>
          <div class="ed-hero-body">
            <div class="ed-eye">
              <span class="ed-eye-date" data-ed="hero-mdate"></span>
              <span class="ed-eye-kind" data-ed="hero-kind"></span>
              <span class="ed-st soon" data-ed="hero-state">未开始</span>
            </div>
            <div class="ed-title" data-ed="hero-title"></div>
            <div class="ed-facts">
              <span class="ed-fact"><span class="ed-fk">时间</span><b data-ed="hero-time">—</b></span>
              <span class="ed-fact"><span class="ed-fk">地点</span><b data-ed="hero-loc">—</b></span>
              <span class="ed-fact"><span class="ed-fk">对象</span><b data-ed="hero-obj">—</b></span>
            </div>
            <p class="ed-content" data-ed="hero-content" hidden></p>
            <p class="ed-foot" data-ed="hero-foot"></p>
          </div>
        </section>

        <div class="ed-ops" data-ed="ops">
          <section class="ed-op" data-ed="checkin-area">
            <div class="ed-op-h">
              <h2>签到</h2>
              <span class="sub" data-ed="checkin-sub"></span>
            </div>
            <div class="body" data-ed="checkin-body"><div class="ed-readonly-inline">加载中…</div></div>
          </section>
          <section class="ed-op" data-ed="leave-area">
            <div class="ed-op-h">
              <h2>请假</h2>
              <span class="sub" data-ed="leave-sub"></span>
            </div>
            <div class="body" data-ed="leave-body"><div class="ed-readonly-inline">加载中…</div></div>
          </section>
        </div>

        <section class="ed-card" data-ed="pieces" hidden>
          <div class="ed-op-h ed-card-h">
            <h2>排练曲目</h2>
            <span class="sub" data-ed="pieces-sub"></span>
          </div>
          <ol class="ed-pieces" data-ed="pieces-list"></ol>
        </section>

        <section class="ed-card" data-ed="att-card">
          <div class="ed-op-h ed-card-h">
            <h2>考勤</h2>
            <span class="sub" data-ed="att-sub">加载中…</span>
          </div>
          <p class="ed-cancelnote" data-ed="att-cancelnote" hidden>这场活动已取消，考勤统计整场排除，不计入任何人。</p>
          <div data-ed="att-summary">
            <div class="ed-sum" data-ed="summary"></div>
            <div class="attbar ed-bar" data-ed="att-barwrap"><b data-ed="att-bar"></b></div>
            <div class="ed-bar-note"><span data-ed="att-barleft"></span><span data-ed="att-note"></span></div>
          </div>
          <div class="ed-filter" data-ed="att-filter" role="tablist" aria-label="考勤筛选" hidden></div>
          <div class="ed-rows">
            <table class="ed-table" data-ed="att-table">
              <thead><tr><th>团员</th><th>状态</th><th>签到信息</th><th class="ed-th-act">操作</th></tr></thead>
              <tbody data-ed="rows"></tbody>
            </table>
            <div class="ed-empty" data-ed="att-empty" hidden></div>
          </div>
        </section>
      </div>
    `;
  }

  /**
   * 挂载一个活动详情实例。
   * @param {HTMLElement} root 宿主容器（独立页传 document.body / #ed-stage；同页浮层传空容器并置 renderMarkup=true）
   * @param {Object} opts { id, me, preview, renderMarkup, standalone, onBack, onMutated }
   */
  function mount(root, opts) {
    const id = String(opts.id || '');
    const standalone = !!opts.standalone;
    if (opts.renderMarkup) {
      root.innerHTML = buildSheetMarkup(opts.backLabel);
    }

    const q = (key) => root.querySelector(`[data-ed="${key}"]`) || (standalone ? document.getElementById(key) : null);

    let me = opts.me || null;
    let ev = null;
    let canceled = false;
    let started = false;
    let ended = false;
    let myRow = null;
    let leaveOpen = false;
    let attFilter = 'all';
    let destroyed = false;
    let gen = 0;

    const backBtn = q('back');
    if (backBtn && typeof opts.onBack === 'function') {
      backBtn.addEventListener('click', (e) => {
        e.preventDefault();
        opts.onBack();
      });
    }

    function markedAtText(iso) {
      const s = BAND.stamp(iso);
      if (!s) return '';
      return String(s).slice(0, 10) === ev.date ? String(s).slice(11) : String(s).slice(5);
    }

    function attBucket(r) {
      if (r.status === 'PRESENT' || r.status === 'PARTIAL') return 'signed';
      if (r.status === 'LEAVE') return 'leave';
      return 'unsigned';
    }

    function syncTimeFlags(item) {
      canceled = item.status === 'CANCELED';
      const startAt = new Date(`${item.date}T${item.startTime}`);
      const endAt = item.endTime ? new Date(`${item.date}T${item.endTime}`) : null;
      const now = new Date();
      started = startAt <= now;
      ended = !!(endAt && !isNaN(endAt.getTime()) && endAt <= now);
    }

    function renderHero() {
      const hero = q('hero');
      if (hero) hero.hidden = false;
      const p = dateParts(ev.date);
      q('hero-month').textContent = p ? p.m + ' 月' : '—';
      q('hero-day').textContent = p ? String(p.d) : '—';
      q('hero-week').textContent = p ? '周' + p.w : '';
      q('hero-mdate').textContent = p ? `${p.m}月${p.d}日 周${p.w}` : '—';
      q('hero-kind').textContent = BAND.kindLabel(ev.kind);
      q('hero-title').textContent = ev.title;
      q('hero-time').textContent = hhmm(ev.startTime) + '–' + hhmm(ev.endTime);
      q('hero-loc').textContent = ev.location || '地点待定';
      q('hero-obj').textContent = ev.sectionName || '全员';

      const st = q('hero-state');
      if (canceled) { st.className = 'ed-st canceled'; st.textContent = '已取消'; }
      else if (ended) { st.className = 'ed-st'; st.textContent = '已结束'; }
      else if (started) { st.className = 'ed-st ok'; st.textContent = '进行中'; }
      else { st.className = 'ed-st soon'; st.textContent = '未开始'; }

      const content = q('hero-content');
      content.hidden = !ev.content;
      content.textContent = ev.content || '';

      const foot = q('hero-foot');
      if (!ev.createdByName) {
        foot.textContent = '';
      } else {
        let text = '由 ' + ev.createdByName + ' 创建';
        if (ev.updatedByName && ev.updatedByName !== ev.createdByName) {
          text += ' · 已被 ' + ev.updatedByName + ' 修改于 ' + BAND.stamp(ev.updatedAt);
        }
        foot.textContent = text;
      }
    }

    function renderCheckin() {
      const area = q('checkin-area');
      const body = q('checkin-body');
      const sub = q('checkin-sub');
      body.innerHTML = '';
      body.hidden = false;
      area.classList.remove('ed-op--compact', 'ed-op--inline');

      if (canceled) {
        area.classList.add('ed-op--compact');
        sub.textContent = '已取消';
        body.hidden = true;
        return;
      }
      if (BAND.noAttend(me) && !ev.myAttendanceStatus) {
        area.classList.add('ed-op--compact');
        sub.textContent = me.status === 'PAUSED' ? '休团中' : '免考勤';
        body.hidden = true;
        return;
      }

      const status = ev.myAttendanceStatus;
      if (status) {
        area.classList.add('ed-op--inline');
        sub.textContent = '';
        let stampText = '已 签 到';
        let stampClass = 'stamp';
        let metaText = '';
        if (status === 'PRESENT') {
          const t = myRow && myRow.markedAt ? markedAtText(myRow.markedAt) : '';
          const by = myRow && myRow.markedByName && myRow.markedByName !== me.name ? myRow.markedByName + ' 代签' : '';
          metaText = [t, by].filter(Boolean).join(' · ');
        } else if (status === 'PARTIAL') {
          stampText = '遗 憾 离 场';
          stampClass = 'stamp is-neutral';
          metaText = myRow && myRow.markedAt ? markedAtText(myRow.markedAt) : '';
        } else if (status === 'LEAVE') {
          stampText = '已 请 假';
          stampClass = 'stamp is-neutral';
        } else if (status === 'ABSENT') {
          stampText = '缺 勤';
          stampClass = 'stamp is-danger';
        } else {
          stampText = status;
        }

        const box = document.createElement('div');
        box.className = 'ed-signed';
        const stamp = document.createElement('span');
        stamp.className = stampClass;
        stamp.textContent = stampText;
        box.appendChild(stamp);
        if (metaText) {
          const meta = document.createElement('span');
          meta.className = 'ed-when-meta';
          meta.textContent = metaText;
          box.appendChild(meta);
        }
        body.appendChild(box);
        return;
      }

      area.classList.add('ed-op--inline');
      sub.textContent = '';

      const wrap = document.createElement('div');
      wrap.className = 'stamp-wrap d-inline-block';
      const btn = document.createElement('button');
      btn.className = 'go';
      btn.type = 'button';
      btn.textContent = '签 到';
      btn.addEventListener('click', async () => {
        if (!await BAND.confirm({ title: '确认签到？', ok: '签 到' })) return;
        try {
          const res = await BAND.must(`/api/events/${id}/attendance`, { method: 'POST', body: {} });
          if (res) {
            BAND.chime();
            const stamp = document.createElement('span');
            stamp.className = 'stamp on';
            stamp.textContent = '已 签 到';
            wrap.appendChild(stamp);
            if (BAND.motion && !BAND.motion.reduced()) {
              const r = stamp.getBoundingClientRect();
              const cx = (r.left + r.width / 2) + 'px';
              const cy = (r.top + r.height / 2) + 'px';
              const halo = document.createElement('span');
              halo.className = 'band-ink-halo';
              halo.style.left = cx; halo.style.top = cy;
              const ring = document.createElement('span');
              ring.className = 'band-ink-ring';
              ring.style.left = cx; ring.style.top = cy;
              document.body.append(halo, ring);
              setTimeout(() => { halo.remove(); ring.remove(); }, 650);
            }
            if (typeof opts.onMutated === 'function') opts.onMutated();
            setTimeout(() => { if (!destroyed) load(); }, 700);
          }
        } catch (err) { /* toast 已弹出 */ }
      });
      wrap.appendChild(btn);
      body.appendChild(wrap);
    }

    function renderLeave() {
      const area = q('leave-area');
      const body = q('leave-body');
      const sub = q('leave-sub');
      body.innerHTML = '';
      body.hidden = false;
      area.classList.remove('ed-op--compact', 'ed-op--inline');

      if (canceled) {
        area.classList.add('ed-op--compact');
        sub.textContent = '已取消';
        body.hidden = true;
        return;
      }
      if (BAND.noAttend(me) && !ev.myAttendanceStatus) {
        area.classList.add('ed-op--compact');
        sub.textContent = me.status === 'PAUSED' ? '休团中' : '免考勤';
        body.hidden = true;
        return;
      }

      const status = ev.myAttendanceStatus;
      if (status) {
        area.classList.add('ed-op--compact');
        sub.textContent = status === 'LEAVE' ? '已请假' : STATUS_TEXT[status] || status;
        body.hidden = true;
        return;
      }
      const leaveStatus = myRow && myRow.leaveStatus;
      if (leaveStatus === 'PENDING') {
        area.classList.add('ed-op--compact');
        sub.textContent = '审批中';
        body.hidden = true;
        return;
      }
      if (leaveStatus === 'APPROVED') {
        area.classList.add('ed-op--compact');
        sub.textContent = '已批准';
        body.hidden = true;
        return;
      }
      if (started) {
        area.classList.add('ed-op--compact');
        sub.textContent = '已开始';
        body.hidden = true;
        return;
      }

      sub.textContent = '';
      if (!leaveOpen) {
        area.classList.add('ed-op--inline');
        const btn = document.createElement('button');
        btn.className = 'go go-ghost';
        btn.type = 'button';
        btn.textContent = '请 假';
        btn.addEventListener('click', () => {
          leaveOpen = true;
          renderLeave();
          const ta = q('leave-reason');
          if (ta) ta.focus();
        });
        body.appendChild(btn);
        return;
      }

      const form = document.createElement('div');
      form.className = 'ed-form';

      const ta = document.createElement('textarea');
      if (standalone) ta.id = 'leave-reason';
      ta.dataset.ed = 'leave-reason';
      ta.setAttribute('aria-label', '请假原因');
      ta.maxLength = 255;
      ta.placeholder = '请假原因…';

      const acts = document.createElement('div');
      acts.className = 'acts';
      const submit = document.createElement('button');
      submit.className = 'go go-sm';
      submit.type = 'button';
      submit.textContent = '提交';
      const cancel = document.createElement('button');
      cancel.className = 'go go-ghost go-sm';
      cancel.type = 'button';
      cancel.textContent = '取消';
      const count = document.createElement('span');
      count.className = 'count';
      count.textContent = '0 / 255';
      acts.append(submit, cancel, count);

      form.append(ta, acts);
      body.appendChild(form);

      ta.addEventListener('input', () => { count.textContent = ta.value.length + ' / 255'; });
      cancel.addEventListener('click', () => {
        leaveOpen = false;
        renderLeave();
      });
      submit.addEventListener('click', async () => {
        const reason = ta.value.trim();
        if (!reason) {
          BAND.toast('请填写请假原因');
          ta.focus();
          return;
        }
        const ok = await BAND.confirm({ title: '提交请假？', body: reason, ok: '提交' });
        if (!ok) return;
        await BAND.must(`/api/events/${id}/leave-requests`, {
          method: 'POST',
          body: { reason },
        });
        leaveOpen = false;
        BAND.toast('已提交', 'success');
        if (typeof opts.onMutated === 'function') opts.onMutated();
        if (!destroyed) load();
      });
      ta.focus();
    }

    function renderPieces(links) {
      const box = q('pieces');
      const host = q('pieces-list');
      host.innerHTML = '';
      if (!links || !links.length) {
        box.hidden = true;
        return;
      }
      box.hidden = false;
      q('pieces-sub').textContent = links.length + ' 首';
      links.forEach((p, i) => {
        const li = document.createElement('li');
        li.className = 'ed-piece';

        const no = document.createElement('span');
        no.className = 'no';
        no.textContent = String(i + 1).padStart(2, '0');

        const mid = document.createElement('span');
        mid.className = 'ed-piece-mid';
        const t = document.createElement('span');
        t.className = 't';
        const a = document.createElement('a');
        a.href = '/piece-detail.html?id=' + encodeURIComponent(p.pieceId);
        a.textContent = p.title || '（曲目已删除）';
        t.appendChild(a);
        mid.appendChild(t);
        if (p.composer) {
          const m = document.createElement('span');
          m.className = 'm';
          m.textContent = p.composer;
          mid.appendChild(m);
        }

        li.append(no, mid);
        if (p.statusLabel) {
          const chip = document.createElement('span');
          chip.className = 'chip';
          chip.textContent = p.statusLabel;
          li.appendChild(chip);
        }
        host.appendChild(li);
      });
    }

    function renderAttFilter(rows) {
      const bar = q('att-filter');
      bar.innerHTML = '';
      if (!rows || !rows.length) {
        bar.hidden = true;
        return;
      }
      bar.hidden = false;

      const counts = { all: rows.length, signed: 0, unsigned: 0, leave: 0 };
      for (const r of rows) counts[attBucket(r)]++;

      const tabs = [
        ['all', '全部', counts.all],
        ['signed', '已签', counts.signed],
        ['unsigned', '未签', counts.unsigned],
        ['leave', '请假', counts.leave],
      ];

      for (const [key, label, cnt] of tabs) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.role = 'tab';
        btn.className = 'ed-fbtn' + (attFilter === key ? ' is-on' : '');
        btn.setAttribute('aria-selected', attFilter === key ? 'true' : 'false');
        const txt = document.createTextNode(label + ' ');
        const num = document.createElement('span');
        num.className = 'ed-fcount';
        num.textContent = String(cnt);
        btn.append(txt, num);
        btn.addEventListener('click', () => {
          if (attFilter === key) return;
          attFilter = key;
          renderAttFilter(rows);
          renderAttRows(rows);
        });
        bar.appendChild(btn);
      }
    }

    function renderAttRows(rows) {
      const table = q('att-table');
      const tbody = q('rows');
      const empty = q('att-empty');
      tbody.innerHTML = '';

      const canChange = me.role === 'ADMIN' || me.role === 'LEADER';
      const canMark = ['ADMIN', 'LEADER'].includes(me.role);
      const hasManage = !canceled && (canMark || canChange);
      table.classList.toggle('ed-table--ro', !hasManage);

      const order = { unsigned: 0, leave: 1, signed: 2 };
      const list = (rows || [])
        .filter((r) => attFilter === 'all' || attBucket(r) === attFilter)
        .slice()
        .sort((a, b) => (attFilter === 'all' ? order[attBucket(a)] - order[attBucket(b)] : 0));

      if (!list.length) {
        table.hidden = true;
        empty.hidden = false;
        const labelMap = { signed: '已签', unsigned: '未签', leave: '请假', all: '' };
        empty.textContent = attFilter === 'all' ? '暂无考勤名单' : `暂无${labelMap[attFilter]}团员`;
        return;
      }
      table.hidden = false;
      empty.hidden = true;

      for (const r of list) {
        const tr = document.createElement('tr');
        tr.className = 'ed-arow';

        const tdWho = document.createElement('td');
        tdWho.className = 'ed-col-who';
        const who = document.createElement('span');
        who.className = 'ed-who';
        const av = document.createElement('span');
        av.className = 'ed-av';
        av.setAttribute('aria-hidden', 'true');
        BAND.paintAvatar(av, r);
        const nm = document.createElement('span');
        nm.className = 'ed-nm';
        const n = document.createElement('span');
        n.className = 'n';
        n.textContent = r.name;
        const s = document.createElement('span');
        s.className = 's';
        s.textContent = r.sectionName || '';
        nm.append(n, s);
        who.append(av, nm);
        tdWho.appendChild(who);

        const tdSt = document.createElement('td');
        tdSt.className = 'ed-col-st';
        const stWrap = document.createElement('span');
        stWrap.className = 'ed-st-wrap';
        const st = document.createElement('span');
        if (r.status === 'PRESENT') { st.className = 'ed-st present'; st.textContent = '出勤'; }
        else if (r.status === 'PARTIAL') { st.className = 'ed-st partial'; st.textContent = '遗憾离场'; }
        else if (r.status === 'LEAVE') { st.className = 'ed-st leave'; st.textContent = '请假'; }
        else if (r.status === 'ABSENT') { st.className = 'ed-st absent'; st.textContent = '缺勤'; }
        else if (canceled) { st.className = 'ed-st soon'; st.textContent = '未签到'; }
        else if (!started) { st.className = 'ed-st soon'; st.textContent = '未开始'; }
        else { st.className = 'ed-st absent'; st.textContent = '缺勤'; }
        stWrap.appendChild(st);
        if (!r.status && r.leaveStatus === 'PENDING') {
          const pend = document.createElement('span');
          pend.className = 'ed-pending-tag';
          pend.textContent = '请假待批';
          stWrap.appendChild(pend);
        }
        tdSt.appendChild(stWrap);

        const tdInfo = document.createElement('td');
        tdInfo.className = 'ed-col-info';
        const parts = [];
        if (r.markedAt) parts.push(markedAtText(r.markedAt));
        if (r.markedByName && r.markedByName !== r.name) parts.push(r.markedByName + ' 代签');
        if (parts.length) {
          const info = document.createElement('span');
          info.className = 'ed-info';
          info.textContent = parts.join(' · ');
          tdInfo.appendChild(info);
        } else {
          tdInfo.classList.add('is-empty');
          const dash = document.createElement('span');
          dash.className = 'ed-dash';
          dash.textContent = '—';
          tdInfo.appendChild(dash);
        }

        const tdAct = document.createElement('td');
        tdAct.className = 'ed-act ed-col-act';
        const onLeave = r.leaveStatus === 'PENDING' || r.leaveStatus === 'APPROVED';
        if (!canceled && canMark && !r.status && !onLeave) {
          const btn = document.createElement('button');
          btn.className = 'go go-ghost go-sm';
          btn.type = 'button';
          btn.textContent = '代签';
          btn.addEventListener('click', async () => {
            if (!await BAND.confirm({ title: `为 ${r.name} 签到？`, ok: '代 签' })) return;
            await BAND.must(`/api/events/${id}/attendance`, { method: 'POST', body: { memberId: r.memberId } });
            BAND.toast(`已为 ${r.name} 签到`, 'success');
            if (typeof opts.onMutated === 'function') opts.onMutated();
            if (!destroyed) load();
          });
          tdAct.appendChild(btn);
        } else if (!canceled && canChange && r.status) {
          const sel = document.createElement('select');
          sel.setAttribute('aria-label', `${r.name} 的考勤状态`);
          sel.innerHTML = '<option value="PRESENT">出勤</option><option value="PARTIAL">遗憾离场</option>'
            + '<option value="LEAVE">请假</option><option value="ABSENT">缺勤</option>';
          sel.value = r.status;
          sel.addEventListener('change', async () => {
            if (!r.recordId) return;
            const ok = await BAND.confirm({
              title: `把 ${r.name} 的考勤从「${STATUS_TEXT[r.status] || r.status}」改成「${STATUS_TEXT[sel.value]}」？`,
            });
            if (!ok) { sel.value = r.status; return; }
            await BAND.must(`/api/attendance/${r.recordId}`, { method: 'PUT', body: { status: sel.value } });
            BAND.toast('已更新', 'success');
            if (typeof opts.onMutated === 'function') opts.onMutated();
            if (!destroyed) load();
          });
          tdAct.appendChild(sel);
        } else {
          tdAct.classList.add('is-empty');
          const none = document.createElement('span');
          none.className = 'none';
          none.textContent = '—';
          tdAct.appendChild(none);
        }

        tr.append(tdWho, tdSt, tdInfo, tdAct);
        tbody.appendChild(tr);
      }
    }

    function renderAtt(d) {
      const sub = q('att-sub');
      const note = q('att-note');
      const barWrap = q('att-barwrap');
      q('att-cancelnote').hidden = !canceled;

      if (canceled) {
        sub.textContent = '已取消，不入统计';
        q('att-summary').hidden = true;
        barWrap.style.setProperty('--r', 0);
      } else {
        q('att-summary').hidden = false;
        sub.textContent = '';

        const cells = started
          ? [
            ['应到', d.expected, ''],
            ['出勤', d.present, ''],
            ['请假', d.leave, ''],
            ['缺勤', d.absent, d.absent ? 'hot' : ''],
            ['出勤率', BAND.ratePct(d.rate, d.expected), 'ed-stat--rate'],
          ]
          : [
            ['应到', d.expected, ''],
            ['出勤', d.present, ''],
            ['请假', d.leave, ''],
            ['未签', d.absent, ''],
            ['出勤率', '—', 'ed-stat--rate'],
          ];

        const sum = q('summary');
        sum.innerHTML = '';
        for (const cell of cells) {
          const box = document.createElement('div');
          box.className = 'ed-stat' + (cell[2] ? ' ' + cell[2] : '');
          const k = document.createElement('div');
          k.className = 'k';
          k.textContent = cell[0];
          const n = document.createElement('div');
          n.className = 'n';
          n.setAttribute('data-count', '');
          n.textContent = String(cell[1]);
          box.append(k, n);
          sum.appendChild(box);
        }

        barWrap.style.setProperty('--r', started ? (d.rate || 0) : 0);
        q('att-barleft').textContent = started
          ? `已出勤 ${d.present} / ${d.expected} 人`
          : `应到 ${d.expected} 人 · 尚未开场`;
        note.textContent = '';
      }

      renderAttFilter(d.rows || []);
      renderAttRows(d.rows || []);
    }

    async function load() {
      const myGen = ++gen;
      if (standalone) {
        me = await BAND.renderNav('events.html');
        if (!me || destroyed || myGen !== gen) return;
      } else if (!me) {
        me = BAND.me || BAND.cachedMe();
        if (!me) return;
      }

      const [evRes, attRes, piecesRes] = await Promise.all([
        BAND.must(`/api/events/${id}`),
        BAND.must(`/api/events/${id}/attendance`),
        BAND.must(`/api/events/${id}/pieces`),
      ]);
      if (destroyed || myGen !== gen) return;

      ev = evRes;
      syncTimeFlags(ev);

      if (standalone) {
        const h1 = document.querySelector('.head h1');
        if (h1) h1.textContent = '活动详情';
      }
      document.title = ev.title + ' · 活动详情';

      myRow = (attRes.rows || []).find((r) => String(r.memberId) === String(me.id)) || null;

      renderHero();
      renderCheckin();
      renderLeave();
      renderAtt(attRes);
      renderPieces(piecesRes);

      BAND.alive(q('att-summary'), q('att-table'));
    }

    // 首帧同步预填头卡（同页展开从第 0 帧即呈现真实标题/时间/地点，无空白等待）
    if (opts.preview) {
      ev = opts.preview;
      syncTimeFlags(ev);
      renderHero();
    }

    load();

    return {
      reload: load,
      hasDirtyLeave() {
        const ta = q('leave-reason');
        return !!(ta && ta.value.trim());
      },
      destroy() {
        destroyed = true;
        gen++;
      },
    };
  }

  /* ---------- Substack 风格同页容器展开 / 收拢（供主页 / 活动管理 / 我的出勤共用） ---------- */
  let activeSheet = null;
  let globalListenersWired = false;

  function computeSheetClip(cardEl, sheetLeft) {
    if (!cardEl || !cardEl.isConnected) return null;
    const r = cardEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0 || r.bottom < 0 || r.top > window.innerHeight) return null;
    const cs = getComputedStyle(cardEl);
    const radius = cs.borderRadius && cs.borderRadius !== '0px' ? cs.borderRadius : '14px';
    const top = Math.max(0, Math.round(r.top));
    const left = Math.max(0, Math.round(r.left - sheetLeft));
    const right = Math.max(0, Math.round(window.innerWidth - r.right));
    const bottom = Math.max(0, Math.round(window.innerHeight - r.bottom));
    return {
      inset: `inset(${top}px ${right}px ${bottom}px ${left}px round ${radius})`,
      top,
    };
  }

  function wireGlobalSheetListeners() {
    if (globalListenersWired) return;
    globalListenersWired = true;
    window.addEventListener('popstate', () => {
      if (activeSheet && !activeSheet.isClosing()) {
        requestCloseSheet('popstate');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !activeSheet || activeSheet.isClosing()) return;
      if (document.querySelector('.modal.show')) return;
      e.preventDefault();
      requestCloseSheet('esc');
    });
  }

  async function requestCloseSheet(via) {
    if (!activeSheet || activeSheet.isClosing()) return;
    if (!activeSheet.isForceClose() && activeSheet.detail && activeSheet.detail.hasDirtyLeave()) {
      if (via === 'popstate') {
        try {
          history.pushState({ bandEventSheet: 'stay' }, '', location.pathname + location.search);
        } catch (e) { /* ignore */ }
      }
      const ok = await BAND.confirm({
        title: '放弃未保存的更改？',
        body: '离开将丢弃当前草稿。',
        ok: '放弃并返回',
        cancel: '继续编辑',
      });
      if (!ok) return;
      activeSheet.setForceClose(true);
      if (via === 'popstate') {
        history.back();
        return;
      }
    }
    if (via === 'button' || via === 'esc') {
      if (history.state && history.state.bandEventSheet) {
        history.back();
        return;
      }
    }
    finishCloseSheet();
  }

  function finishCloseSheet() {
    const s = activeSheet;
    if (!s || s.isClosing()) return;
    s.setClosing(true);

    const cleanup = () => {
      if (s.detail) s.detail.destroy();
      s.host.remove();
      document.documentElement.style.overflow = '';
      document.title = s.prevTitle;
      if (activeSheet === s) activeSheet = null;
      if (s.isMutated() && typeof s.onMutated === 'function') s.onMutated();
    };

    const reduced = BAND.motion && BAND.motion.reduced();
    const isDesktop = window.innerWidth > 720;
    const mainEl = document.querySelector('.main');
    const sheetLeft = isDesktop && mainEl ? Math.max(0, Math.round(mainEl.getBoundingClientRect().left)) : 0;
    s.host.style.setProperty('--ev-sheet-left', sheetLeft + 'px');
    const clip = computeSheetClip(s.cardEl, sheetLeft);

    if (reduced || typeof s.sheet.animate !== 'function') {
      cleanup();
      return;
    }

    s.backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-in', fill: 'forwards' });
    const anim = clip
      ? s.sheet.animate([
          { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1, offset: 0 },
          { opacity: 1, offset: 0.58 },
          { clipPath: clip.inset, opacity: 0, offset: 1 },
        ], { duration: 290, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' })
      : s.sheet.animate([
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(.97)' },
        ], { duration: 220, easing: 'cubic-bezier(.32, .72, 0, 1)', fill: 'forwards' });

    anim.onfinish = anim.oncancel = cleanup;
  }

  function openSheet(cardEl, opts = {}) {
    const eventId = opts.id ?? (opts.preview && opts.preview.id);
    if (!eventId || activeSheet) return;
    wireGlobalSheetListeners();

    const isDesktop = window.innerWidth > 720;
    const mainEl = document.querySelector('.main');
    const sheetLeft = isDesktop && mainEl ? Math.max(0, Math.round(mainEl.getBoundingClientRect().left)) : 0;
    const clip = computeSheetClip(cardEl, sheetLeft);

    const host = document.createElement('div');
    host.className = 'ev-sheet-host';
    host.style.setProperty('--ev-sheet-left', sheetLeft + 'px');

    const backdrop = document.createElement('div');
    backdrop.className = 'ev-sheet-backdrop';
    backdrop.setAttribute('aria-hidden', 'true');

    const sheet = document.createElement('div');
    sheet.className = 'ev-sheet';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', (opts.preview && opts.preview.title) || '活动详情');

    const inner = document.createElement('div');
    inner.className = 'ev-sheet-inner';
    sheet.appendChild(inner);
    host.append(backdrop, sheet);
    document.body.appendChild(host);

    const prevTitle = document.title;
    let mutated = false;
    let closing = false;
    let forceClose = false;

    const detail = mount(inner, {
      id: eventId,
      me: opts.me || BAND.me || BAND.cachedMe(),
      preview: opts.preview || null,
      renderMarkup: true,
      backLabel: opts.backLabel || '返回主页',
      onBack: () => requestCloseSheet('button'),
      onMutated: () => { mutated = true; },
    });

    document.documentElement.style.overflow = 'hidden';
    try {
      history.pushState({ bandEventSheet: String(eventId) }, '', `/event-detail.html?id=${eventId}`);
    } catch (e) { /* ignore */ }

    activeSheet = {
      host, backdrop, sheet, inner, detail, cardEl, prevTitle,
      onMutated: opts.onMutated,
      isMutated: () => mutated,
      isClosing: () => closing,
      setClosing: (v) => { closing = v; },
      isForceClose: () => forceClose,
      setForceClose: (v) => { forceClose = v; },
    };

    const reduced = BAND.motion && BAND.motion.reduced();
    if (!reduced && clip && typeof sheet.animate === 'function') {
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out', fill: 'both' });
      sheet.animate([
        { clipPath: clip.inset, opacity: 0.78, offset: 0 },
        { opacity: 1, offset: 0.22 },
        { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1, offset: 1 },
      ], { duration: 340, easing: 'cubic-bezier(.16, 1, .3, 1)' });
      const dy = Math.max(-20, Math.min(28, (clip.top - 72) * 0.14));
      inner.animate([
        { opacity: 0, transform: `translateY(${dy}px)` },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 320, easing: 'cubic-bezier(.16, 1, .3, 1)' });
    }
  }

  return { mount, openSheet };
})();
