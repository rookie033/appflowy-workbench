'use strict';

/**
 * 轻量 JSON 存储层：零依赖、原子写入、按集合 CRUD。
 * 单用户本地工作台场景，数据量小，全量读写足够可靠。
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const COLLECTIONS = ['tasks', 'recurring', 'painpoints', 'learning', 'knowledge'];

function defaultData() {
  return {
    tasks: [],
    recurring: [],
    painpoints: [],
    learning: [],
    knowledge: [],
    settings: {
      workspaceName: '我的工作台',
      reminderTime: '17:30',
      feishuWebhook: '',
      timezoneOffset: 8,
      lastDailyReminderDate: ''
    }
  };
}

class Store {
  constructor(filePath) {
    this.filePath = filePath;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this._writeLock = Promise.resolve();
    this.data = this._load();
  }

  _load() {
    try {
      if (!fs.existsSync(this.filePath)) {
        const fresh = defaultData();
        this._writeSync(fresh);
        return fresh;
      }
      const raw = fs.readFileSync(this.filePath, 'utf8');
      if (!raw.trim()) return defaultData();
      const parsed = JSON.parse(raw);
      // 合并默认值，兼容旧版本缺字段
      const base = defaultData();
      for (const key of Object.keys(base)) {
        if (parsed[key] === undefined) parsed[key] = base[key];
      }
      for (const key of Object.keys(base.settings)) {
        if (parsed.settings[key] === undefined) parsed.settings[key] = base.settings[key];
      }
      return parsed;
    } catch (err) {
      console.error('[store] 加载数据失败，使用空数据:', err.message);
      return defaultData();
    }
  }

  _writeSync(obj) {
    const tmp = this.filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), 'utf8');
    fs.renameSync(tmp, this.filePath);
  }

  // 串行化写入，避免并发请求互相覆盖
  persist() {
    this._writeLock = this._writeLock.then(() => {
      this._writeSync(this.data);
    }).catch(err => {
      console.error('[store] 写入失败:', err.message);
    });
    return this._writeLock;
  }

  newId() {
    return crypto.randomBytes(8).toString('hex');
  }

  all(collection) {
    if (!COLLECTIONS.includes(collection)) throw new Error('未知集合: ' + collection);
    return this.data[collection];
  }

  get(collection, id) {
    return this.all(collection).find(x => x.id === id) || null;
  }

  add(collection, item) {
    const list = this.all(collection);
    const record = Object.assign({ id: this.newId(), createdAt: Date.now() }, item);
    list.push(record);
    this.persist();
    return record;
  }

  update(collection, id, patch) {
    const record = this.get(collection, id);
    if (!record) return null;
    // 禁止覆盖系统字段
    const { id: _id, createdAt: _c, ...safe } = patch;
    Object.assign(record, safe, { updatedAt: Date.now() });
    this.persist();
    return record;
  }

  remove(collection, id) {
    const list = this.all(collection);
    const idx = list.findIndex(x => x.id === id);
    if (idx < 0) return false;
    list.splice(idx, 1);
    this.persist();
    return true;
  }

  settings(patch) {
    if (patch && typeof patch === 'object') {
      const { ...safe } = patch;
      Object.assign(this.data.settings, safe);
      this.persist();
    }
    return this.data.settings;
  }

  snapshot() {
    return JSON.parse(JSON.stringify(this.data));
  }
}

module.exports = { Store, COLLECTIONS, defaultData };
