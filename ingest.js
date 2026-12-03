/* 本地凭证导入：OCR / PDF / 支付宝账单 CSV / 备份。
   全部在本机处理；不上传、不请求外部服务；解析不出的字段留空，不猜。 */

export const BILL_TYPES = ['花呗分期', '花呗未还', '自动续费', '生活缴费', '保险缴费', '退款入账', '收入', '一般消费'];

const KW = {
  自动续费: /自动续费|连续包月|连续包年|免密|代扣|自动扣款|续费/,
  花呗分期: /花呗分期|分期付款|分期还款/,
  花呗未还: /花呗.*(还款|账单)|花呗-.*还款/,
  生活缴费: /电费|水费|燃气|暖气|话费|流量|宽带|物业费|生活缴费/,
  保险缴费: /保险|保费|蚂蚁保|投保|续保/,
};

/* 七类识别：顺序即优先级；都不命中落一般消费 */
export function classifyBill(row) {
  const text = [row.party, row.desc, row.category, row.note].filter(Boolean).join(' ');
  if (row.dir === '收入') return /退款|退货|退回|理赔/.test(text) ? '退款入账' : '收入';
  for (const t of ['保险缴费', '花呗分期', '花呗未还', '自动续费', '生活缴费']) {
    if (KW[t].test(text)) return t;
  }
  return '一般消费';
}

/* 目标：消费票（case）还是资金案卷（financeCase） */
export function routeOf(type) {
  if (type === '收入') return '流水';
  if (type === '退款入账') return '核查';
  if (type === '一般消费') return '消费票';
  return '资金案卷';
}

/* 轻量 CSV 解析：支持引号内逗号、CRLF、BOM */
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim() !== ''));
}

const pick = (header, names) => {
  for (const n of names) {
    const i = header.findIndex(h => h.includes(n));
    if (i >= 0) return i;
  }
  return -1;
};

/* 支付宝账单：找表头行，按列名取字段；无表头返回空 */
export function parseAlipayCsv(text) {
  const rows = parseCsv(text.replace(/^﻿/, ''));
  const hi = rows.findIndex(r => r.join('').includes('交易时间') && r.join('').includes('金额'));
  if (hi < 0) return { rows: [], header: null };
  const header = rows[hi].map(x => String(x).trim());
  const idx = {
    time: pick(header, ['交易时间', '时间']),
    category: pick(header, ['交易分类', '分类']),
    party: pick(header, ['交易对方', '对方']),
    desc: pick(header, ['商品说明', '商品', '说明']),
    dir: pick(header, ['收/支', '收支']),
    amount: pick(header, ['金额']),
    status: pick(header, ['交易状态', '状态']),
    order: pick(header, ['交易订单号', '订单号']),
    note: pick(header, ['备注']),
  };
  const out = [];
  for (const r of rows.slice(hi + 1)) {
    const get = k => (idx[k] >= 0 ? String(r[idx[k]] ?? '').trim() : '');
    const rawAmount = get('amount').replace(/[¥￥,\s]/g, '');
    if (!/^-?\d+(\.\d{1,2})?$/.test(rawAmount)) continue;
    const dirRaw = get('dir');
    const dir = /收入|入账|\+/.test(dirRaw) ? '收入' : /支出|出账|-/.test(dirRaw) ? '支出' : '';
    const item = {
      time: get('time'), category: get('category'), party: get('party'),
      desc: get('desc'), dir, amount: String(Math.abs(Number(rawAmount)).toFixed(2)),
      status: get('status'), order: get('order'), note: get('note'),
    };
    item.type = classifyBill(item);
    item.route = routeOf(item.type);
    out.push(item);
  }
  return { rows: out, header };
}

/* 从纯文本抽商户/金额/日期/订单号；抽不到返回空串 */
export function parseFields(text) {
  const t = String(text || '').replace(/\r/g, '\n').replace(/[ \t]+/g, ' ');
  const lines = t.split('\n').map(x => x.trim()).filter(Boolean);
  const dateM = t.match(/(20\d{2})[-年/.](\d{1,2})[-月/.](\d{1,2})/);
  const date = dateM ? `${dateM[1]}-${String(dateM[2]).padStart(2, '0')}-${String(dateM[3]).padStart(2, '0')}` : '';
  const orderM = t.match(/\b([A-Za-z0-9]{10,32})\b/);
  let amount = '';
  const am = t.match(/(?:实付|合计|总计|应付|金额)[^\d]{0,6}[¥￥]?\s*(\d+(?:\.\d{1,2})?)/);
  if (am) amount = Number(am[1]).toFixed(2);
  else {
    const all = [...t.matchAll(/[¥￥]\s*(\d+(?:\.\d{1,2})?)/g)].map(m => Number(m[1])).filter(n => n > 0);
    if (all.length) amount = Math.max(...all).toFixed(2);
  }
  const skip = /订单|金额|时间|日期|支付|合计|实付|商品|收货|地址|电话|发票|编号|单号|¥|￥|\d{4,}/;
  const merchant = lines.find(l => l.length >= 2 && l.length <= 24 && !skip.test(l) && /[一-龥A-Za-z]/.test(l)) || '';
  return { merchant, amount, date, order: orderM ? orderM[1] : '' };
}

/* 图片 OCR：Tesseract 本地 wasm；未加载时抛错由调用方提示 */
export async function ocrImage(file, onProgress) {
  if (!window.Tesseract) throw new Error('OCR 组件未加载');
  const { data } = await window.Tesseract.recognize(file, 'chi_sim', {
    workerPath: 'vendor/worker.min.js',
    corePath: 'vendor',
    langPath: 'vendor/lang-fast',
    logger: m => onProgress && onProgress(m),
  });
  return data.text || '';
}

/* PDF 文本层抽取；扫描件无文本层时返回空串，由调用方提示改用截图 */
export async function pdfText(file) {
  if (!window.pdfjsLib) throw new Error('PDF 组件未加载');
  window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
  const buf = await file.arrayBuffer();
  const doc = await window.pdfjsLib.getDocument({ data: buf }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 8); i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map(x => x.str).join(' '));
  }
  return pages.join('\n');
}

/* 备份 ZIP / JSON：返回解析后的对象，由调用方校验 kind */
export async function readBackup(file) {
  if (file.name.endsWith('.json')) return JSON.parse(await file.text());
  if (!window.JSZip) throw new Error('ZIP 组件未加载');
  const zip = await window.JSZip.loadAsync(file);
  const entry = Object.keys(zip.files).find(n => /backup.*\.json$|\.json$/i.test(n) && !zip.files[n].dir);
  if (!entry) throw new Error('压缩包里没有可识别的备份 JSON');
  return JSON.parse(await zip.files[entry].async('string'));
}

/* 保单/预付合同：只保留机构、金额、期限与签署日；证件号、手机号、原文不保存 */
export function parsePolicy(text, fileName){
  if (!window.PG || typeof window.PG.parsePolicyDoc !== 'function') return null;
  try { return window.PG.parsePolicyDoc(text, fileName); } catch (e) { return null; }
}
