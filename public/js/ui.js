/* UI 工具：转义、日期、DOM、toast、弹窗 */

// 防 XSS：所有用户输入渲染前转义
function esc(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function shiftDate(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function weekdayCN(dateStr) {
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return names[new Date(dateStr + 'T00:00:00').getDay()];
}

function $(sel) { return document.querySelector(sel); }
function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
}

/**
 * 通用弹窗。fields: [{key,label,type,value,options,placeholder,hint,rows}]
 * onSave(values) 返回 false 表示保留弹窗。
 */
function openModal(title, fields, onSave) {
  $('#modalTitle').textContent = title;
  const body = $('#modalBody');
  body.innerHTML = fields.map(f => {
    const v = f.value === undefined || f.value === null ? '' : f.value;
    let ctrl;
    if (f.type === 'textarea') {
      ctrl = `<textarea data-key="${f.key}" rows="${f.rows || 3}" placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
    } else if (f.type === 'select') {
      ctrl = `<select data-key="${f.key}">${(f.options || []).map(o => {
        const val = typeof o === 'object' ? o.value : o;
        const label = typeof o === 'object' ? o.label : o;
        return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(label)}</option>`;
      }).join('')}</select>`;
    } else if (f.type === 'checkbox') {
      ctrl = `<label class="checkbox-label"><input type="checkbox" data-key="${f.key}" ${v ? 'checked' : ''}> ${esc(f.checkLabel || '')}</label>`;
    } else {
      ctrl = `<input type="${f.type || 'text'}" data-key="${f.key}" value="${esc(v)}" placeholder="${esc(f.placeholder || '')}" ${f.type === 'number' ? 'min="0"' : ''}>`;
    }
    return `<div class="form-field"><label>${esc(f.label)}</label>${ctrl}${f.hint ? `<div class="hint">${esc(f.hint)}</div>` : ''}</div>`;
  }).join('');

  const modal = $('#modal');
  modal.hidden = false;
  const close = () => { modal.hidden = true; };
  $('#modalClose').onclick = close;
  $('#modalCancel').onclick = close;
  modal.onclick = e => { if (e.target === modal) close(); };
  $('#modalSave').onclick = async () => {
    const values = {};
    body.querySelectorAll('[data-key]').forEach(node => {
      values[node.dataset.key] = node.type === 'checkbox' ? node.checked : node.value;
    });
    const r = await onSave(values);
    if (r !== false) close();
  };
  // 首个输入框聚焦
  const first = body.querySelector('input,textarea,select');
  if (first) setTimeout(() => first.focus(), 30);
}

function confirmDialog(msg, onYes) {
  if (window.confirm(msg)) onYes();
}
