/* 办事扩展的纯计算。金额用整数分，日期用公历日期，结果不写案卷。 */
export function dateOnly(raw) {
  const value = String(raw || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || +value.slice(0, 4) < 1900) return null;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? value : null;
}

export function cents(raw, label = '金额') {
  const value = String(raw ?? '').trim();
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(value)) throw new Error(`${label}请输入非负数字，最多两位小数。`);
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

export const yuan = amount => `¥${(amount / 100).toFixed(2)}`;

export function required(raw, label, max = 120) {
  const value = String(raw ?? '').trim();
  if (!value || value.length > max) throw new Error(`${label}请输入 1–${max} 个字符。`);
  return value;
}

export function quantity(raw, label, minimum = 0) {
  const value = String(raw ?? '').trim();
  if (!/^\d{1,5}$/.test(value) || Number(value) < minimum) throw new Error(`${label}请输入不小于 ${minimum} 的整数。`);
  return Number(value);
}

// CSV 支持带引号、逗号和双引号转义。业务字段不接受跨行内容。
function csvLine(line) {
  const cells = line.match(/(?:^|,)(?:"(?:[^"]|"")*"|[^",]*)/g) || [];
  if (cells.join('') !== line) throw new Error('CSV 格式有误，请核对引号或列数。');
  return cells.map((cell, i) => {
    const value = (i ? cell.slice(1) : cell).trim();
    return value.startsWith('"') ? value.slice(1, -1).replaceAll('""', '"') : value;
  });
}

export const BILL_HEADER = '日期,商户,金额,类型,渠道,流水标识';
const BILL_KINDS = new Set(['订阅', '消费', '退款', '转账', '还款', '理财', '收入', '保费']);

export function auditRows(text, {merchant = '', closed = ''} = {}) {
  const lines = required(text, '合成账单', 24000).replace(/^﻿/, '').split(/\r?\n/)
    .map((text, index) => ({text, line: index + 1})).filter(row => row.text.trim());
  if (lines[0].text.trim() !== BILL_HEADER || lines.length < 2 || lines.length > 121) throw new Error(`使用示例列头「${BILL_HEADER}」，填写 1–120 条。`);
  if (closed && !dateOnly(closed)) throw new Error('关闭日期无效。');
  if (closed && !merchant.trim()) throw new Error('复查扣款时请填写要核对的服务。');
  const rows = lines.slice(1).map(({text, line}) => {
    const fields = csvLine(text);
    const [date, payee, raw, kind, channel, reference] = fields;
    if (fields.length !== 6 || !dateOnly(date) || !BILL_KINDS.has(kind)) throw new Error(`第 ${line} 行：核对日期、类型和六列内容。`);
    return {line, date, merchant: required(payee, '商户', 40), amount: cents(raw), kind,
      channel: required(channel, '渠道', 30), ref: (reference || '').slice(0, 40), reasons: []};
  });
  const seen = new Map();
  const subscriptions = new Map();
  let gross = 0;
  for (const row of rows) {
    if (row.kind === '退款' || row.kind === '收入') {
      row.reasons.push(`${row.kind}单列，不计入消费支出`);
      continue;
    }
    if (['转账', '还款', '理财'].includes(row.kind)) {
      row.reasons.push(`${row.kind}排除，不计入消费支出`);
      continue;
    }
    const key = row.ref && JSON.stringify([row.ref, row.date, row.amount, row.merchant]);
    if (key && seen.has(key)) {
      row.reasons.push(`流水标识、日期、商户和金额相同，与第 ${seen.get(key)} 行重复`);
      continue;
    }
    if (key) seen.set(key, row.line);
    row.included = true;
    gross += row.amount;
    if (row.kind === '订阅') {
      if (!subscriptions.has(row.merchant)) subscriptions.set(row.merchant, []);
      subscriptions.get(row.merchant).push(row);
    } else row.reasons.push('计入消费支出，未标记订阅');
  }
  for (const entries of subscriptions.values()) {
    entries.sort((a, b) => a.date.localeCompare(b.date) || a.line - b.line);
    entries.forEach((row, i) => {
      const last = entries[i - 1];
      row.reasons.push(`来源标记为订阅，本次可见 ${entries.length} 条`);
      if (last && row.date > last.date && row.amount > last.amount) row.reasons.push(`${last.amount <= 100 ? '可能试用转正' : '相邻记录涨价'}，对照第 ${last.line} 行 ${yuan(last.amount)}`);
      if (closed && row.merchant === merchant.trim() && row.date > closed) row.reasons.push('关闭记录之后仍有扣款候选，由你核对协议和原始流水');
    });
  }
  const matched = rows.filter(row => row.included && row.kind === '订阅' && row.merchant === merchant.trim() && closed && row.date > closed);
  return {rows, gross, services: subscriptions.size, matched};
}

export function evaluateReply(reply, promised, asOf, amount, target) {
  const observation = cents(amount || '0', '候选入账');
  const dispute = cents(target, '争议金额');
  if (!dateOnly(asOf)) throw new Error('请选择本次复查日。');
  if (promised && !dateOnly(promised)) throw new Error('承诺日期无效。');
  const overdue = Boolean(promised && asOf > promised);
  const payment = observation === 0 ? '暂未看到匹配入账' : observation < dispute ? '部分到账候选' : '有同额或更高入账候选';
  return {reply: required(reply, '商家回复原话', 600), promised, asOf, observation, overdue, payment};
}

export function assessRisk(text) {
  const input = required(text, '通知描述', 600);
  const cues = [
    [/验证码|校验码|动态密码/, '要求提供验证码'],
    [/共享屏幕|远程控制|远程协助/, '要求共享屏幕或远程协助'],
    [/安全账户|保证金|解冻费|刷流水/, '要求转往指定账户或交费'],
    [/关闭.{0,8}(免密|会员|扣费)|退款链接|陌生链接|http[s]?:/i, '要求通过外部指示操作或点链接']
  ].filter(([pattern]) => pattern.test(input)).map(([, label]) => label);
  return cues;
}

export function quote(lines) {
  const parts = required(lines, '分项报价', 3000).split(/\r?\n/).filter(line => line.trim());
  if (parts.length > 20) throw new Error('每份报价最多 20 项。');
  const items = parts.map((line, index) => {
    const [name, count, price, extra] = line.split(',');
    if (extra !== undefined) throw new Error(`第 ${index + 1} 行使用「项目,数量,单价」。`);
    const item = required(name, '项目', 60);
    const units = quantity(count, '数量', 1);
    const priceCents = cents(price, '单价');
    if (units > 1000 || priceCents > 100000000) throw new Error('单项数量最多 1000，单价最多 100 万元。');
    return {item, units, priceCents, sum: units * priceCents};
  });
  return {items, total: items.reduce((sum, row) => sum + row.sum, 0)};
}

export function calendarText({id, date, title}) {
  if (!dateOnly(date)) throw new Error('核对日期后才能导出日历。');
  const clean = title.replaceAll('\\', '\\\\').replaceAll(';', '\\;').replaceAll(',', '\\,').replace(/\r?\n/g, '\\n');
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Piaogen//Demo Tasks//ZH', 'BEGIN:VEVENT',
    `UID:${id}@piaogen-demo.local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${date.replaceAll('-', '')}`,
    `SUMMARY:票根示例 · ${clean}`, 'END:VEVENT', 'END:VCALENDAR'];
  const encoder = new TextEncoder();
  return lines.map(line => {
    let part = '', bytes = 0;
    const folded = [];
    for (const character of line) {
      const size = encoder.encode(character).length;
      if (bytes + size > 75) { folded.push(part); part = ' '; bytes = 1; }
      part += character;
      bytes += size;
    }
    return [...folded, part].join('\r\n');
  }).join('\r\n') + '\r\n';
}
