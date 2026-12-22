/* API 封装：统一 fetch + 错误处理 */
const API = {
  async _req(method, path, body) {
    const opt = { method, headers: {} };
    if (body !== undefined) {
      opt.headers['Content-Type'] = 'application/json';
      opt.body = JSON.stringify(body);
    }
    let res;
    try {
      res = await fetch('/api' + path, opt);
    } catch (e) {
      throw new Error('无法连接服务，请确认服务已启动');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || ('请求失败 ' + res.status));
    return data;
  },

  state() { return this._req('GET', '/state'); },
  health() { return this._req('GET', '/health'); },
  settings() { return this._req('GET', '/settings'); },
  saveSettings(s) { return this._req('PUT', '/settings', s); },
  list(coll) { return this._req('GET', '/' + coll); },
  add(coll, item) { return this._req('POST', '/' + coll, item); },
  update(coll, id, patch) { return this._req('PATCH', '/' + coll + '/' + id, patch); },
  remove(coll, id) { return this._req('DELETE', '/' + coll + '/' + id); },
  checkReminder() { return this._req('POST', '/reminder/check', {}); }
};
