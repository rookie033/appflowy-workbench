/* 各模块视图渲染。全局状态 STATE 由 app.js 维护，渲染函数只读+调用操作后刷新。 */

const STATUS_COLS = [
  { key: 'todo', label: '待办' },
  { key: 'doing', label: '进行中' },
  { key: 'verify', label: '待验证' },
  { key: 'done', label: '已完成' }
];
const PRIORITIES = [
  { value: 'high', label: '高' }, { value: 'mid', label: '中' }, { value: 'low', label: '低' }
];
const CATEGORIES = ['绩效系统', 'QAD导入', '运维', '学习', '其他'];

/* ===================== 每日清单 ===================== */
function renderDaily() {
  const date = STATE.ui.dailyDate;
  const tasks = STATE.data.tasks.filter(t => t.date === date);
  const done = tasks.filter(t => t.done).length;
  const pending = tasks.length - done;

  const cols = STATUS_COLS.map(col => {
    const items = tasks.filter(t => (t.status || 'todo') === col.key);
    const cards = items.map(t => `
      <div class="task-card ${t.done ? 'done' : ''}" draggable="true" data-id="${t.id}">
        <div class="task-row">
          <div class="task-check ${t.done ? 'checked' : ''}" data-act="toggle" data-id="${t.id}">✓</div>
          <div class="task-title">${esc(t.title)}</div>
          <div class="task-actions">
            <button class="icon-btn" data-act="edit" data-id="${t.id}" title="编辑">✎</button>
            <button class="icon-btn" data-act="del" data-id="${t.id}" title="删除">🗑</button>
          </div>
        </div>
        <div class="task-meta">
          <span class="tag ${esc(t.priority || '')}">${({ high: '高', mid: '中', low: '低' })[t.priority] || '中'}</span>
          ${t.category ? `<span class="tag">${esc(t.category)}</span>` : ''}
          ${t.note ? `<span class="tag" title="${esc(t.note)}">📝</span>` : ''}
        </div>
      </div>`).join('');
    return `<div class="kanban-col ${col.key}">
      <div class="kanban-col-head">
        <span class="kanban-col-title">${col.label}</span>
        <span class="kanban-col-count">${items.length}</span>
      </div>
      ${cards || '<div style="color:var(--text-faint);font-size:12px;text-align:center;padding:16px 0">拖拽任务到此</div>'}
    </div>`;
  }).join('');

  return `
    <div class="view-head">
      <div><div class="view-title">每日清单</div>
        <div class="view-desc">前一天晚上或当天早上写下任务，完成后勾选。17:30 自动提醒未完成项。</div></div>
    </div>
    <div class="daily-toolbar">
      <div class="date-nav">
        <button class="btn btn-ghost" data-act="prev-day">◀</button>
        <input type="date" id="dailyDate" value="${date}">
        <button class="btn btn-ghost" data-act="next-day">▶</button>
        <button class="btn btn-ghost" data-act="today">今天</button>
      </div>
      <div class="stats">
        <span class="stat-pill">今日 <b>${tasks.length}</b></span>
        <span class="stat-pill">已完成 <b>${done}</b></span>
        <span class="stat-pill">未完成 <b>${pending}</b></span>
      </div>
    </div>
    <div class="quick-add">
      <input type="text" id="quickTask" placeholder="输入任务，回车添加（可先写明天）…">
      <select id="quickPriority">${PRIORITIES.map(p => `<option value="${p.value}" ${p.value === 'mid' ? 'selected' : ''}>优先级:${p.label}</option>`).join('')}</select>
      <select id="quickCategory">${CATEGORIES.map(c => `<option value="${c}">${c}</option>`).join('')}</select>
      <button class="btn btn-primary" data-act="quick-add">＋ 添加</button>
      <button class="btn" data-act="add-tomorrow">＋ 明天</button>
    </div>
    <div class="kanban">${cols}</div>`;
}

/* ===================== 周期任务 ===================== */
function renderRecurring() {
  const items = STATE.data.recurring;
  const typeLabel = { monthly: '每月', biweekly: '每半月', weekly: '每周', daily: '每天' };
  const rows = items.map(r => {
    const rule = r.rule || {};
    let detail = '';
    if (rule.type === 'monthly') detail = `每月 ${rule.dayOfMonth} 日`;
    else if (rule.type === 'biweekly') detail = `每半月（基准 ${rule.anchorDate || '-'}）`;
    else if (rule.type === 'weekly') detail = `每周 ${(rule.weekdays || []).map(d => ['日','一','二','三','四','五','六'][d]).join('、')}`;
    else if (rule.type === 'daily') detail = '每天';
    return `<tr>
      <td><b>${esc(r.title)}</b>${r.note ? `<div class="hint">${esc(r.note)}</div>` : ''}</td>
      <td><span class="tag">${typeLabel[rule.type] || '-'}</span></td>
      <td>${esc(detail)}</td>
      <td>${esc(r.time || STATE.settings.reminderTime)}</td>
      <td>${r.enabled === false ? '<span class="tag">已停用</span>' : '<span class="tag low">启用中</span>'}</td>
      <td>${esc(r.lastFired || '未触发')}</td>
      <td><button class="icon-btn" data-act="edit-rec" data-id="${r.id}" title="编辑">✎</button>
          <button class="icon-btn" data-act="del-rec" data-id="${r.id}" title="删除">🗑</button></td>
    </tr>`;
  }).join('');

  return `
    <div class="view-head">
      <div><div class="view-title">周期任务</div>
        <div class="view-desc">固定周期事项（月中审批单、半月服务器重启等），到期自动通过飞书提醒你。</div></div>
      <div class="view-actions"><button class="btn btn-primary" data-act="add-rec">＋ 新增周期任务</button></div>
    </div>
    ${items.length ? `<table class="data-table">
      <thead><tr><th>任务</th><th>类型</th><th>规则</th><th>提醒时间</th><th>状态</th><th>上次触发</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table>` : emptyState('🔁', '还没有周期任务', '点右上角新增一个，如"每月15日提交审批单"')}`;
}

/* ===================== 痛点库 ===================== */
function renderPainpoints() {
  const items = STATE.data.painpoints;
  const cards = items.map(p => {
    const sols = (p.solutions || []).map((s, i) => `
      <div class="sol-block">
        <div class="sol-head">
          <span>方案 ${i + 1}</span>
          ${s.isCurrent ? '<span class="sol-current">当前采用</span>' : ''}
          <span>${esc(s.status || '')}</span>
          <button class="icon-btn" data-act="edit-sol" data-id="${p.id}" data-idx="${i}" title="编辑方案">✎</button>
          <button class="icon-btn" data-act="del-sol" data-id="${p.id}" data-idx="${i}" title="删除方案">🗑</button>
        </div>
        <div class="sol-content">${esc(s.content)}</div>
      </div>`).join('');
    return `<div class="card pain-card">
      <div class="pain-head">
        <span class="pain-title">${esc(p.title)}</span>
        <button class="icon-btn" data-act="edit-pain" data-id="${p.id}" title="编辑">✎</button>
        <button class="icon-btn" data-act="del-pain" data-id="${p.id}" title="删除">🗑</button>
      </div>
      ${p.scene ? `<div class="pain-scene">现象/背景：${esc(p.scene)}</div>` : ''}
      ${sols || '<div class="hint">暂无解决方案，点下方添加</div>'}
      <div style="margin-top:10px"><button class="btn btn-ghost" data-act="add-sol" data-id="${p.id}">＋ 添加解决方案</button></div>
      ${p.landing ? `<div class="landing-block"><div class="landing-label">落地情况</div>${esc(p.landing)}</div>` : ''}
    </div>`;
  }).join('');

  return `
    <div class="view-head">
      <div><div class="view-title">工作痛点库</div>
        <div class="view-desc">遇到的工作痛点持续记录，每个痛点下可追加多条解决方案与落地情况。</div></div>
      <div class="view-actions"><button class="btn btn-primary" data-act="add-pain">＋ 新增痛点</button></div>
    </div>
    ${items.length ? `<div class="pain-list">${cards}</div>` : emptyState('🧩', '还没有痛点记录', '点右上角新增，把工作中反复遇到的问题沉淀下来')}`;
}

/* ===================== 学习计划 ===================== */
function renderLearning() {
  const items = STATE.data.learning;
  const statusMap = { want: '想学', learning: '学习中', mastered: '已掌握', paused: '搁置' };
  const cols = ['want', 'learning', 'mastered', 'paused'].map(key => {
    const list = items.filter(x => x.status === key);
    const rows = list.map(x => `
      <div class="task-card" data-id="${x.id}">
        <div class="task-row">
          <div class="task-title"><b>${esc(x.title)}</b></div>
          <div class="task-actions">
            <button class="icon-btn" data-act="edit-learn" data-id="${x.id}">✎</button>
            <button class="icon-btn" data-act="del-learn" data-id="${x.id}">🗑</button>
          </div>
        </div>
        <div class="progress-wrap" style="margin-top:10px">
          <div class="progress-bar"><div class="progress-fill" style="width:${Number(x.progress) || 0}%"></div></div>
          <span class="progress-num">${Number(x.progress) || 0}%</span>
        </div>
        <div class="task-meta">
          ${x.category ? `<span class="tag">${esc(x.category)}</span>` : ''}
          ${x.targetDate ? `<span class="tag">目标 ${esc(x.targetDate)}</span>` : ''}
          ${x.source ? `<a class="tag" href="${esc(x.source)}" target="_blank" rel="noopener">资料↗</a>` : ''}
        </div>
        ${x.note ? `<div class="hint" style="margin-top:6px">${esc(x.note)}</div>` : ''}
      </div>`).join('');
    return `<div class="kanban-col ${key}">
      <div class="kanban-col-head"><span class="kanban-col-title">${statusMap[key]}</span><span class="kanban-col-count">${list.length}</span></div>
      ${rows || '<div style="color:var(--text-faint);font-size:12px;text-align:center;padding:16px 0">暂无</div>'}
    </div>`;
  }).join('');

  return `
    <div class="view-head">
      <div><div class="view-title">学习计划</div>
        <div class="view-desc">列举要学习的内容（如国外 AI 软件、模型），用看板追踪状态与进度。</div></div>
      <div class="view-actions"><button class="btn btn-primary" data-act="add-learn">＋ 新增学习项</button></div>
    </div>
    <div class="daily-toolbar"><div class="stats">
      <span class="stat-pill">想学 <b>${items.filter(x => x.status === 'want').length}</b></span>
      <span class="stat-pill">学习中 <b>${items.filter(x => x.status === 'learning').length}</b></span>
      <span class="stat-pill">已掌握 <b>${items.filter(x => x.status === 'mastered').length}</b></span>
    </div></div>
    <div class="kanban">${cols}</div>`;
}

/* ===================== 知识库 ===================== */
function renderKnowledge() {
  const items = STATE.data.knowledge;
  const q = (STATE.ui.knowledgeQuery || '').toLowerCase();
  const filtered = items.filter(k =>
    !q || (k.title + ' ' + k.category + ' ' + (k.tags || []).join(' ') + ' ' + k.content).toLowerCase().includes(q)
  );
  const rows = filtered.map(k => `
    <div class="card pain-card">
      <div class="pain-head">
        <span class="pain-title">${esc(k.title)}</span>
        ${k.category ? `<span class="tag">${esc(k.category)}</span>` : ''}
        <button class="icon-btn" data-act="edit-know" data-id="${k.id}">✎</button>
        <button class="icon-btn" data-act="del-know" data-id="${k.id}">🗑</button>
      </div>
      <div class="pain-scene">${esc(k.content)}</div>
      <div class="task-meta">${(k.tags || []).map(t => `<span class="tag low">#${esc(t)}</span>`).join('')}
        ${k.updatedAt ? `<span class="tag">更新 ${esc(new Date(k.updatedAt).toLocaleDateString())}</span>` : ''}</div>
    </div>`).join('');

  return `
    <div class="view-head">
      <div><div class="view-title">运维知识库</div>
        <div class="view-desc">沉淀运维小问题与解决方案。后续可导出接入 MaxKB 训练智能体、嵌入飞书问答。</div></div>
      <div class="view-actions">
        <button class="btn" data-act="export-kb">⬇ 导出训练语料</button>
        <button class="btn btn-primary" data-act="add-know">＋ 新增条目</button>
      </div>
    </div>
    <div class="daily-toolbar">
      <input type="text" id="kbSearch" class="form-field-input" style="flex:1;max-width:420px;border:1px solid var(--border-strong);border-radius:6px;padding:8px 12px;outline:none" placeholder="🔍 搜索标题/分类/标签/内容…" value="${esc(STATE.ui.knowledgeQuery || '')}">
      <span class="stat-pill">共 <b>${filtered.length}</b> 条</span>
    </div>
    ${filtered.length ? `<div class="pain-list">${rows}</div>` : emptyState('🧠', items.length ? '没有匹配的条目' : '知识库是空的', items.length ? '换个关键词试试' : '把遇到过的运维问题和解决办法记下来')}`;
}

/* ===================== 设置 ===================== */
function renderSettings() {
  const s = STATE.settings;
  return `
    <div class="view-head">
      <div><div class="view-title">设置</div><div class="view-desc">工作台名称、提醒时间与飞书推送。</div></div>
    </div>
    <div class="settings-section">
      <div class="card settings-card">
        <h3>基础设置</h3>
        <div class="desc">修改后点保存立即生效。</div>
        <div class="form-field"><label>工作台名称</label><input id="setName" value="${esc(s.workspaceName)}"></div>
        <div class="form-row">
          <div class="form-field"><label>每日收尾提醒时间</label><input id="setTime" type="time" value="${esc(s.reminderTime)}"><div class="hint">到点扫描当天未完成项并推送</div></div>
          <div class="form-field"><label>时区偏移（小时）</label><input id="setTz" type="number" value="${esc(s.timezoneOffset)}"><div class="hint">中国为 8</div></div>
        </div>
        <div class="form-field"><label>飞书群机器人 Webhook</label><input id="setHook" value="${esc(s.feishuWebhook)}" placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/...">
          <div class="hint">群设置 → 群机器人 → 添加自定义机器人，复制 webhook 地址。留空则只在本机记录日志。</div></div>
        <div class="form-field"><label>加签密钥（可选）</label><input id="setSecret" value="${esc(s.feishuSecret || '')}" placeholder="若机器人开启了签名校验">
          <div class="hint">开启签名校验的机器人需填写 Secret，否则推送会失败。</div></div>
        <button class="btn btn-primary" data-act="save-settings">保存设置</button>
      </div>
      <div class="card settings-card">
        <h3>功能与数据</h3>
        <div class="desc">本工作台基于 AppFlowy 的产品形态定制，覆盖你的 5 项需求。</div>
        <div class="feature-grid">
          <div class="feature-item"><div class="fi-title">☑ 每日清单</div><div class="fi-desc">看板四列 + 勾选完成 + 17:30 收尾提醒</div></div>
          <div class="feature-item"><div class="fi-title">🔁 周期任务</div><div class="fi-desc">每月/半月/每周/每天规则 + 到期提醒</div></div>
          <div class="feature-item"><div class="fi-title">🧩 痛点库</div><div class="fi-desc">痛点 → 多方案 → 落地情况的树形沉淀</div></div>
          <div class="feature-item"><div class="fi-title">📚 学习计划</div><div class="fi-desc">看板状态 + 进度条 + 资料链接</div></div>
          <div class="feature-item"><div class="fi-title">🧠 知识库</div><div class="fi-desc">条目沉淀 + 搜索 + 导出训练语料（接 MaxKB）</div></div>
          <div class="feature-item"><div class="fi-title">📤 导入导出</div><div class="fi-desc">全量 JSON 备份，换机/清缓存不丢数据</div></div>
        </div>
      </div>
      <div class="card settings-card">
        <h3>提醒日志（最近 100 条）</h3>
        <div class="desc">记录每日收尾与周期任务的触发情况。</div>
        <div id="logList">${(STATE.logs || []).map(l => `<div class="log-line"><span class="lvl-${l.level}">[${l.level}]</span> ${esc(l.ts)} · ${esc(l.msg)}</div>`).join('') || '<div class="hint">暂无日志</div>'}</div>
      </div>
    </div>`;
}

function emptyState(icon, title, desc) {
  return `<div class="empty"><div class="empty-icon">${icon}</div><div style="font-size:15px;color:var(--text)">${title}</div><div style="margin-top:6px">${desc}</div></div>`;
}
