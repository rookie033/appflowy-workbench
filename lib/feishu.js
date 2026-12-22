'use strict';

/**
 * 飞书自定义机器人 webhook 推送（Node 内置 https，零依赖）。
 * 在飞书群 -> 设置 -> 群机器人 -> 添加自定义机器人 获取 webhook。
 */
const https = require('https');
const http = require('http');

function postJson(webhook, payload) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = new URL(webhook);
    } catch (e) {
      return reject(new Error('webhook 地址非法'));
    }
    const mod = url.protocol === 'https:' ? https : http;
    const body = JSON.stringify(payload);
    const req = mod.request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) },
      timeout: 10000
    }, res => {
      let raw = '';
      res.on('data', c => (raw += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw));
        } catch (_) {
          resolve({ raw });
        }
      });
    });
    req.on('timeout', () => req.destroy(new Error('请求超时')));
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

/**
 * 发送文本消息。支持加签机器人：webhook 可带 secret 参数，此处按加签规范处理。
 */
async function sendText(webhook, text, secret) {
  if (!webhook) return { skipped: true, reason: '未配置 webhook' };
  const payload = { msg_type: 'text', content: { text } };

  // 飞书加签：timestamp + "\n" + secret 做 HMAC-SHA256，base64
  if (secret) {
    const crypto = require('crypto');
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const sign = crypto.createHmac('sha256', secret)
      .update(timestamp + '\n' + secret)
      .digest('base64');
    payload.timestamp = timestamp;
    payload.sign = sign;
  }

  try {
    const resp = await postJson(webhook, payload);
    const ok = resp && (resp.code === 0 || resp.StatusCode === 0 || resp.ok === true);
    return { ok, resp };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

module.exports = { sendText };
