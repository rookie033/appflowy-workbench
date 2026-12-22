'use strict';

/**
 * 提醒引擎：
 *  - 每日收尾：到 reminderTime（默认 17:30）扫描当天未完成事项，推送飞书
 *  - 周期任务：monthly / biweekly / weekly / daily 规则，到期推送
 * 说明：服务需在运行状态才会触发；飞书群机器人 webhook 无需公网回调（出站推送）。
 */
const { sendText } = require('./feishu');

function pad(n) { return String(n).padStart(2, '0'); }

// 按配置时区偏移得到本地日期串 YYYY-MM-DD 与 HH:mm
function localNow(offsetHours) {
  const offset = (typeof offsetHours === 'number' ? offsetHours : 8) * 3600 * 1000;
  const d = new Date(Date.now() + offset);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    dayOfMonth: d.getUTCDate(),
    dayOfWeek: d.getUTCDay() // 0=周日
  };
}

function fmtPriority(p) {
  return ({ high: '高', mid: '中', low: '低' })[p] || p || '未设';
}

class ReminderEngine {
  constructor(store) {
    this.store = store;
    this.timer = null;
    this.logs = [];
  }

  _log(level, msg) {
    const entry = { ts: new Date().toISOString(), level, msg };
    this.logs.unshift(entry);
    if (this.logs.length > 100) this.logs.pop();
    console.log(`[reminder][${level}] ${msg}`);
  }

  _push(text) {
    const s = this.store.settings();
    if (!s.feishuWebhook) {
      this._log('warn', '未配置飞书 webhook，仅记录日志：' + text.replace(/\n/g, ' '));
      return Promise.resolve({ skipped: true });
    }
    return sendText(s.feishuWebhook, text, s.feishuSecret).then(r => {
      if (r.ok) this._log('info', '飞书推送成功');
      else this._log('error', '飞书推送失败: ' + (r.error || JSON.stringify(r.resp)));
      return r;
    });
  }

  // 周期任务是否应在今天触发
  isRecurringDue(rule, now) {
    if (!rule || rule.type !== 'recurring' || rule.enabled === false) return false;
    const r = rule.rule || {};
    switch (r.type) {
      case 'monthly':
        return now.dayOfMonth === Number(r.dayOfMonth);
      case 'biweekly': {
        // 以 anchor 日期为基准，每隔 14 天
        if (!r.anchorDate) return false;
        const anchor = new Date(r.anchorDate + 'T00:00:00Z');
        const cur = new Date(now.date + 'T00:00:00Z');
        if (isNaN(anchor.getTime())) return false;
        const days = Math.floor((cur - anchor) / 86400000);
        return days >= 0 && days % 14 === 0;
      }
      case 'weekly': {
        const days = (r.weekdays || []).map(Number);
        return days.includes(now.dayOfWeek);
      }
      case 'daily':
        return true;
      default:
        return false;
    }
  }

  // 执行一次检查（供定时器与手动 API 共用）
  async checkOnce() {
    const s = this.store.settings();
    const now = localNow(s.timezoneOffset);
    const today = now.date;
    const results = [];

    // 1) 每日收尾提醒
    if (now.time >= s.reminderTime && s.lastDailyReminderDate !== today) {
      const pending = this.store.all('tasks').filter(t => t.date === today && !t.done);
      const allToday = this.store.all('tasks').filter(t => t.date === today);
      if (allToday.length > 0) {
        const head = pending.length > 0
          ? `⏰ 下班收尾提醒（${s.reminderTime}）：今天还有 ${pending.length} 项未完成`
          : `✅ 下班收尾提醒（${s.reminderTime}）：今天的任务已全部完成`;
        const lines = pending.slice(0, 20).map(t => `• [${fmtPriority(t.priority)}] ${t.title}`);
        const text = [head, ...lines].join('\n') + (pending.length > 20 ? `\n…另有 ${pending.length - 20} 项` : '');
        const r = await this._push(text);
        results.push({ type: 'daily', text, ...r });
      }
      // 无论是否有任务都标记，避免同一天重复检查
      this.store.settings({ lastDailyReminderDate: today });
    }

    // 2) 周期任务提醒
    for (const item of this.store.all('recurring')) {
      if (!this.isRecurringDue(item, now)) continue;
      const dueTime = item.time || s.reminderTime;
      if (now.time < dueTime) continue;
      if (item.lastFired === today) continue;
      const text = `🔁 周期任务提醒：${item.title}\n${item.note ? '备注：' + item.note + '\n' : ''}（日期 ${today}）`;
      const r = await this._push(text);
      results.push({ type: 'recurring', id: item.id, text, ...r });
      // 标记已触发
      this.store.update('recurring', item.id, { lastFired: today });
    }

    return results;
  }

  start() {
    if (this.timer) return;
    this._log('info', '提醒引擎启动，每 30 秒检查一次');
    // 启动后 5 秒先跑一次
    setTimeout(() => this.checkOnce().catch(e => this._log('error', e.message)), 5000);
    this.timer = setInterval(() => this.checkOnce().catch(e => this._log('error', e.message)), 30000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

module.exports = { ReminderEngine, localNow };
