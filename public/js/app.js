/* 主控：状态、渲染调度、事件委托、CRUD */

const STATE = {
  data: { tasks: [], recurring: [], painpoints: [], learning: [], knowledge: [] },
  settings: {},
  logs: [],
  ui: { view: 'daily', dailyDate: todayStr(), knowledgeQuery: '' }
};

const VIEW_TITLES = {
  daily: '每日清单', recurring: '周期任务', painpoints: '痛点库',
  learning: '学习计划', knowledge: '知识库', settings: '设置'
};
const RENDERERS = {
  daily: renderDaily, recurring: renderRecurring, painpoints: renderPainpoints,
  learning: renderLearning, knowledge: renderKnowledge, settings: renderSettings
};

/* ---------- 数据加载 ---------- */
async function loadState() {
  const r = await API.state();
  STATE.data = r.data;
  STATE.settings = r.data.settings;
  STATE.logs = r.logs || [];
}

async function refresh() {
  await loadState();
  render();
}

/* ---------- 渲染调度 ---------- */
function render() {
  const view = STATE.ui.view;
  $('#viewContainer').innerHTML = RENDERERS[view]();
  $('#crumbView').textContent = VIEW_TITLES[view];
  $('#workspaceName').textContent = STATE.settings.workspaceName || '我的工作台';
  $('#crumbWorkspace').textContent = STATE.settings.workspaceName || '我的工作台';
  $('#workspaceBadge').textContent = (STATE.settings.workspaceName || '工').slice(0, 1);
  document.querySelectorAll('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.view === view));
  bindViewEvents();
}

function switchView(view) {
  STATE.ui.view = view;
  render();
}

/* ---------- 各视图事件绑定 ---------- */
function bindViewEvents() {
  const view = STATE.ui.view;

  // 每日清单
  if (view === 'daily') {
    const dateInput = $('#dailyDate');
    if (dateInput) dateInput.onchange = e => { STATE.ui.dailyDate = e.target.value || todayStr(); render(); };
    const q = $('#quickTask');
    if (q) q.onkeydown = e => { if (e.key === 'Enter') quickAddTask(); };
    // 拖拽
    document.querySelectorAll('.task-card[draggable]').forEach(card => {
      card.ondragstart = e => { e.dataTransfer.setData('text/plain', card.dataset.id); card.classList.add('dragging'); };
      card.ondragend = () => card.classList.remove('dragging');
      card.ondragover = e => { e.preventDefault(); card.classList.add('drag-over'); };
      card.ondragleave = () => card.classList.remove('drag-over');
      card.ondrop = e => {
        e.preventDefault(); card.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain');
        const col = card.closest('.kanban-col').classList;
        let status = 'todo';
        if (col.contains('doing')) status = 'doing';
        else if (col.contains('verify')) status = 'verify';
        else if (col.contains('done')) status = 'done';
        const patch = { status };
        if (status === 'done') patch.done = true;
        else patch.done = false;
        API.update('tasks', id, patch).then(refresh).catch(e => toast(e.message));
      };
    });
  }

  // 知识库搜索
  if (view === 'knowledge') {
    const kb = $('#kbSearch');
    if (kb) {
      let timer;
      kb.oninput = e => {
        clearTimeout(timer);
        const val = e.target.value;
        timer = setTimeout(() => {
          STATE.ui.knowledgeQuery = val;
          render();
          const box = $('#kbSearch');
          if (box) { box.focus(); box.setSelectionRange(val.length, val.length); }
        }, 250);
      };
    }
  }

  // 容器内的通用 data-act 点击委托
  $('#viewContainer').onclick = handleAction;
}

/* ---------- 动作分发 ---------- */
async function handleAction(e) {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const act = btn.dataset.act;
  const id = btn.dataset.id;

  try {
    switch (act) {
      // ---- 每日清单 ----
      case 'prev-day': STATE.ui.dailyDate = shiftDate(STATE.ui.dailyDate, -1); render(); break;
      case 'next-day': STATE.ui.dailyDate = shiftDate(STATE.ui.dailyDate, 1); render(); break;
      case 'today': STATE.ui.dailyDate = todayStr(); render(); break;
      case 'quick-add': quickAddTask(); break;
      case 'add-tomorrow': quickAddTask(shiftDate(STATE.ui.dailyDate, 1)); break;
      case 'toggle': {
        const t = STATE.data.tasks.find(x => x.id === id);
        await API.update('tasks', id, { done: !t.done, status: !t.done ? 'done' : 'todo' });
        await refresh(); break;
      }
      case 'edit': editTask(id); break;
      case 'del': confirmDialog('删除这条任务？', async () => { await API.remove('tasks', id); await refresh(); }); break;

      // ---- 周期任务 ----
      case 'add-rec': editRecurring(null); break;
      case 'edit-rec': editRecurring(id); break;
      case 'del-rec': confirmDialog('删除这个周期任务？', async () => { await API.remove('recurring', id); await refresh(); }); break;

      // ---- 痛点库 ----
      case 'add-pain': editPain(null); break;
      case 'edit-pain': editPain(id); break;
      case 'del-pain': confirmDialog('删除这个痛点及其所有方案？', async () => { await API.remove('painpoints', id); await refresh(); }); break;
      case 'add-sol': editSolution(id, null); break;
      case 'edit-sol': editSolution(id, Number(btn.dataset.idx)); break;
      case 'del-sol': confirmDialog('删除这条解决方案？', async () => {
        const p = STATE.data.painpoints.find(x => x.id === id);
        p.solutions.splice(Number(btn.dataset.idx), 1);
        await API.update('painpoints', id, { solutions: p.solutions });
        await refresh();
      });

      // ---- 学习计划 ----
      case 'add-learn': editLearning(null); break;
      case 'edit-learn': editLearning(id); break;
      case 'del-learn': confirmDialog('删除这个学习项？', async () => { await API.remove('learning', id); await refresh(); }); break;

      // ---- 知识库 ----
      case 'add-know': editKnowledge(null); break;
      case 'edit-know': editKnowledge(id); break;
      case 'del-know': confirmDialog('删除这条知识？', async () => { await API.remove('knowledge', id); await refresh(); }); break;
      case 'export-kb': exportKB(); break;

      // ---- 设置 ----
      case 'save-settings': {
        const s = {
          workspaceName: $('#setName').value.trim() || '我的工作台',
          reminderTime: $('#setTime').value || '17:30',
          timezoneOffset: Number($('#setTz').value) || 8,
          feishuWebhook: $('#setHook').value.trim(),
          feishuSecret: $('#setSecret').value.trim()
        };
        await API.saveSettings(s);
        await refresh();
        toast('设置已保存');
        break;
      }
    }
  } catch (err) {
    toast(err.message);
  }
}

/* ---------- 具体编辑弹窗 ---------- */
async function quickAddTask(targetDate) {
  const input = $('#quickTask');
  const title = input.value.trim();
  if (!title) { toast('请输入任务内容'); return; }
  await API.add('tasks', {
    title,
    date: targetDate || STATE.ui.dailyDate,
    status: 'todo',
    priority: $('#quickPriority').value,
    category: $('#quickCategory').value,
    done: false
  });
  await refresh();
  toast('已添加');
}

function editTask(id) {
  const t = STATE.data.tasks.find(x => x.id === id);
  openModal('编辑任务', [
    { key: 'title', label: '任务内容', value: t.title },
    { key: 'date', label: '日期', type: 'date', value: t.date },
    { key: 'status', label: '状态', type: 'select', value: t.status || 'todo', options: STATUS_COLS.map(c => ({ value: c.key, label: c.label })) },
    { key: 'priority', label: '优先级', type: 'select', value: t.priority || 'mid', options: PRIORITIES },
    { key: 'category', label: '分类', type: 'select', value: t.category || '其他', options: CATEGORIES },
    { key: 'note', label: '备注', type: 'textarea', value: t.note }
  ], async v => {
    if (!v.title.trim()) { toast('任务内容不能为空'); return false; }
    await API.update('tasks', id, { ...v, done: v.status === 'done' });
    await refresh();
  });
}

function editRecurring(id) {
  const r = id ? STATE.data.recurring.find(x => x.id === id) : null;
  const rule = r ? (r.rule || {}) : {};
  openModal(id ? '编辑周期任务' : '新增周期任务', [
    { key: 'title', label: '任务名称', value: r ? r.title : '', placeholder: '如：月中提交审批单' },
    { key: 'type', label: '重复类型', type: 'select', value: rule.type || 'monthly', options: [
      { value: 'monthly', label: '每月' }, { value: 'biweekly', label: '每半月（每14天）' },
      { value: 'weekly', label: '每周' }, { value: 'daily', label: '每天' }] },
    { key: 'dayOfMonth', label: '每月几日（仅"每月"用）', type: 'number', value: rule.dayOfMonth || 15 },
    { key: 'anchorDate', label: '基准日期（仅"每半月"用）', type: 'date', value: rule.anchorDate || todayStr() },
    { key: 'weekdays', label: '每周几（仅"每周"用，逗号分隔 0=周日）', value: (rule.weekdays || [1]).join(','), placeholder: '如 1,3,5 表示周一三五' },
    { key: 'time', label: '提醒时间', type: 'time', value: r ? (r.time || '09:00') : '09:00' },
    { key: 'enabled', label: '', type: 'checkbox', value: r ? r.enabled !== false : true, checkLabel: '启用' },
    { key: 'note', label: '备注', type: 'textarea', value: r ? r.note : '' }
  ], async v => {
    if (!v.title.trim()) { toast('任务名称不能为空'); return false; }
    const type = v.type;
    const newRule = { type };
    if (type === 'monthly') newRule.dayOfMonth = Number(v.dayOfMonth) || 15;
    if (type === 'biweekly') newRule.anchorDate = v.anchorDate || todayStr();
    if (type === 'weekly') newRule.weekdays = v.weekdays.split(',').map(x => Number(x.trim())).filter(x => !isNaN(x) && x >= 0 && x <= 6);
    const payload = { title: v.title.trim(), rule: newRule, time: v.time || '09:00', enabled: v.enabled, note: v.note };
    if (id) await API.update('recurring', id, payload);
    else await API.add('recurring', payload);
    await refresh();
  });
}

function editPain(id) {
  const p = id ? STATE.data.painpoints.find(x => x.id === id) : null;
  openModal(id ? '编辑痛点' : '新增痛点', [
    { key: 'title', label: '痛点标题', value: p ? p.title : '' },
    { key: 'scene', label: '现象 / 背景', type: 'textarea', value: p ? p.scene : '', placeholder: '什么场景下遇到这个问题' },
    { key: 'landing', label: '落地情况', type: 'textarea', value: p ? p.landing : '', placeholder: '当前落地进展、效果' }
  ], async v => {
    if (!v.title.trim()) { toast('标题不能为空'); return false; }
    if (id) await API.update('painpoints', id, v);
    else await API.add('painpoints', { ...v, solutions: [] });
    await refresh();
  });
}

function editSolution(painId, idx) {
  const p = STATE.data.painpoints.find(x => x.id === painId);
  const s = idx === null ? null : p.solutions[idx];
  openModal(idx === null ? '添加解决方案' : '编辑解决方案', [
    { key: 'content', label: '方案内容', type: 'textarea', rows: 5, value: s ? s.content : '' },
    { key: 'status', label: '状态', value: s ? (s.status || '') : '', placeholder: '如：验证中 / 已落地' },
    { key: 'isCurrent', label: '', type: 'checkbox', value: s ? !!s.isCurrent : false, checkLabel: '设为"当前采用"方案' }
  ], async v => {
    if (!v.content.trim()) { toast('方案内容不能为空'); return false; }
    const sols = p.solutions.slice();
    const item = { content: v.content.trim(), status: v.status, isCurrent: v.isCurrent };
    if (idx === null) sols.push(item);
    else sols[idx] = item;
    if (v.isCurrent) sols.forEach((x, i) => { if (i !== (idx === null ? sols.length - 1 : idx)) x.isCurrent = false; });
    await API.update('painpoints', painId, { solutions: sols });
    await refresh();
  });
}

function editLearning(id) {
  const x = id ? STATE.data.learning.find(y => y.id === id) : null;
  openModal(id ? '编辑学习项' : '新增学习项', [
    { key: 'title', label: '学习主题', value: x ? x.title : '', placeholder: '如：Ollama / Qwen3 / Dify' },
    { key: 'status', label: '状态', type: 'select', value: x ? x.status : 'want', options: [
      { value: 'want', label: '想学' }, { value: 'learning', label: '学习中' },
      { value: 'mastered', label: '已掌握' }, { value: 'paused', label: '搁置' }] },
    { key: 'progress', label: '进度 (%)', type: 'number', value: x ? x.progress : 0 },
    { key: 'category', label: '分类', value: x ? x.category : 'AI' },
    { key: 'source', label: '资料链接', value: x ? x.source : '', placeholder: 'https://...' },
    { key: 'targetDate', label: '目标日期', type: 'date', value: x ? x.targetDate : '' },
    { key: 'note', label: '笔记', type: 'textarea', value: x ? x.note : '' }
  ], async v => {
    if (!v.title.trim()) { toast('学习主题不能为空'); return false; }
    v.progress = Math.max(0, Math.min(100, Number(v.progress) || 0));
    if (id) await API.update('learning', id, v);
    else await API.add('learning', v);
    await refresh();
  });
}

function editKnowledge(id) {
  const k = id ? STATE.data.knowledge.find(x => x.id === id) : null;
  openModal(id ? '编辑知识条目' : '新增知识条目', [
    { key: 'title', label: '问题 / 标题', value: k ? k.title : '', placeholder: '如：QAD 导入中文乱码怎么处理' },
    { key: 'category', label: '分类', value: k ? k.category : '运维' },
    { key: 'tags', label: '标签（逗号分隔）', value: k ? (k.tags || []).join(',') : '', placeholder: 'QAD,编码,ERP' },
    { key: 'content', label: '内容 / 解决方案', type: 'textarea', rows: 7, value: k ? k.content : '' }
  ], async v => {
    if (!v.title.trim()) { toast('标题不能为空'); return false; }
    const payload = {
      title: v.title.trim(), category: v.category,
      tags: v.tags.split(',').map(t => t.trim()).filter(Boolean),
      content: v.content
    };
    if (id) await API.update('knowledge', id, payload);
    else await API.add('knowledge', payload);
    await refresh();
  });
}

/* ---------- 导入导出 ---------- */
function exportKB() {
  const items = STATE.data.knowledge;
  const text = items.map((k, i) => `### ${i + 1}. ${k.title}\n\n分类：${k.category || ''}\n标签：${(k.tags || []).join('、')}\n\n${k.content}\n`).join('\n---\n\n');
  downloadFile('知识库语料.md', text, 'text/markdown;charset=utf-8');
  toast(`已导出 ${items.length} 条`);
}

function downloadFile(name, content, type) {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- 初始化 ---------- */
async function init() {
  // 导航
  document.querySelectorAll('.nav-item').forEach(n => {
    n.onclick = () => switchView(n.dataset.view);
  });
  // 顶栏
  $('#btnExport').onclick = () => {
    downloadFile('工作台备份-' + todayStr() + '.json', JSON.stringify(STATE.data, null, 2), 'application/json');
    toast('备份已导出');
  };
  $('#fileImport').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const obj = JSON.parse(text);
      for (const coll of ['tasks', 'recurring', 'painpoints', 'learning', 'knowledge']) {
        if (Array.isArray(obj[coll])) {
          for (const item of obj[coll]) await API.add(coll, item);
        }
      }
      if (obj.settings) await API.saveSettings(obj.settings);
      await refresh();
      toast('导入完成');
    } catch (err) {
      toast('导入失败：' + err.message);
    }
    e.target.value = '';
  };
  $('#btnRemind').onclick = async () => {
    try {
      const r = await API.checkReminder();
      toast(r.results && r.results.length ? `已检查，触发 ${r.results.length} 条提醒` : '已检查，当前无需提醒');
      await refresh();
    } catch (err) { toast(err.message); }
  };

  // 连接状态
  try {
    await loadState();
    $('#statusDot').classList.add('online');
    $('#statusText').textContent = '服务已连接';
  } catch (err) {
    $('#statusDot').classList.add('offline');
    $('#statusText').textContent = '连接失败';
    toast(err.message);
  }
  render();

  // 每 60 秒静默刷新日志与数据
  setInterval(() => {
    if (document.visibilityState === 'visible') {
      loadState().then(() => {
        if (STATE.ui.view === 'settings') render();
      }).catch(() => {});
    }
  }, 60000);
}

document.addEventListener('DOMContentLoaded', init);
