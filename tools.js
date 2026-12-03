/**
 * R3 合成任务工具契约（无依赖、无网络、无存储、无 DOM 监听）。
 * TOOL_IDS: string[]；renderTool(id, draft={}) => 完整任务 HTML（不是弹窗）。
 * runTool(id, values) => {ok, html?, error?}；values 为普通对象或 FormData。
 * 父级委托处理 #tool-form submit / [data-tool-back] click；维护会话草稿，
 * 将 error 写入 #tool-error 并解除 hidden，将 html 写入 #tool-result。
 * 所有字段有 name；返回按钮不提交；结果不表示真实执行、保存或已追回。
 */
import { CHANNELS } from './channel-data.js';

export const TOOL_IDS = Object.freeze(['inbox', 'bill', 'return', 'renew', 'benefit', 'prepaid', 'compare', 'channel', 'request', 'warranty', 'family']);

const META = {
  inbox: ['收件箱', '先贴通知，再选要办的事', '识别通知'],
  bill: ['账单月报', '先预览范围，再整理账单', '预览账单'],
  return: ['还能退', '有依据的事项，才核对期限', '核对适用条件'],
  renew: ['续费决策', '先选停、降、留，再自己去操作', '预览续费选择'],
  benefit: ['权益账本', '先选券、积分、囤货或储值', '预览权益记录'],
  prepaid: ['储值卡', '核对未使用部分，不预判应退额', '核对未使用部分'],
  compare: ['比价卡', '只算你提供的价格', '计算到手价差'],
  channel: ['找谁', '先选问题，再看官方路径', '查看办理步骤'],
  request: ['诉求助手', '四格事实核对完，再生成草稿', '预览诉求草稿'],
  warranty: ['保修卡', '核对购买日与合同月数', '核对保修条件'],
  family: ['家庭体检单', '先选成员与范围，再预览', '预览家庭体检单']
};
const TYPES = ['花呗分期', '花呗未还', '自动续费', '生活缴费', '保险缴费', '退款入账', '收入'];
const SOURCES = ['手动填写', '订单截图', '电子发票', '保单/合同', '账单CSV', '合成示例'];
const UNKNOWN = new Set(['', '未知', '不确定', '待核对', 'unknown']);
const MAX_MONEY = 999999999.99;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const get = (values, name) => String((typeof values?.get === 'function' ? values.get(name) : values?.[name]) ?? '').trim();
const checked = (values, name) => ['true', 'on', '1', 'yes'].includes(get(values, name));
const moneyText = n => `${n.toFixed(2)} 元`;
function text(values, name, label, required = true, max = 500) {
  const value = get(values, name);
  if (required && !value) throw new Error(`请填写${label}。`);
  if (value.length > max) throw new Error(`${label}请控制在 ${max} 字以内。`);
  return value;
}
function pick(values, name, label, options) {
  const value = get(values, name);
  if (!options.includes(value)) throw new Error(`请选择${label}。`);
  return value;
}
function amount(values, name, label, {optional = false, zero = true} = {}) {
  const raw = get(values, name);
  if (optional && UNKNOWN.has(raw)) return null;
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(raw)) throw new Error(`${label}请填写最多两位小数的非负金额。`);
  const value = Number(raw);
  if (value > MAX_MONEY || (!zero && value <= 0)) throw new Error(`${label}必须大于 0，且不超过 ${MAX_MONEY}。`);
  return value;
}
function integer(values, name, label, optional = false, allowZero = false) {
  const raw = get(values, name);
  if (optional && UNKNOWN.has(raw)) return null;
  if (!/^\d{1,5}$/.test(raw) || Number(raw) < (allowZero ? 0 : 1)) throw new Error(`${label}应为${allowZero ? '非负' : '正'}整数。`);
  return Number(raw);
}
function date(values, name, label) {
  const raw = get(values, name);
  if (UNKNOWN.has(raw)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${label}请填写 YYYY-MM-DD，未知可留空。`);
  const value = new Date(`${raw}T00:00:00Z`);
  if (!Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== raw || Number(raw.slice(0, 4)) < 1900) throw new Error(`${label}不是有效日期。`);
  return value;
}
const iso = value => value ? value.toISOString().slice(0, 10) : '待核对';
function input(draft, name, label, options = {}) {
  const {type = 'text', hint = '', required = false, max = 500} = options;
  return `<label class="field"><span>${esc(label)}</span><input name="${name}" data-tool-field="${name}" type="${type}" value="${esc(get(draft, name))}" maxlength="${max}"${required ? ' required' : ''}${type === 'text' && options.numeric ? ' inputmode="decimal"' : ''}>${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
}
function select(draft, name, label, options) {
  const current = get(draft, name);
  return `<label class="field"><span>${esc(label)}</span><select name="${name}" data-tool-field="${name}"><option value="">请选择</option>${options.map(value => `<option value="${esc(value)}"${current === value ? ' selected' : ''}>${esc(value)}</option>`).join('')}</select></label>`;
}
function area(draft, name, label, hint = '', max = 3000) {
  return `<label class="field"><span>${esc(label)}</span><textarea name="${name}" data-tool-field="${name}" rows="5" maxlength="${max}">${esc(get(draft, name))}</textarea>${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
}
function check(draft, name, label) {
  return `<label class="field"><span><input type="checkbox" name="${name}" value="on"${checked(draft, name) ? ' checked' : ''}> ${esc(label)}</span></label>`;
}
const field = (d, n, l, hint = '') => input(d, n, l, {hint});
const cash = (d, n, l, hint = '') => input(d, n, l, {numeric: true, hint});
const day = (d, n, l) => field(d, n, l, 'YYYY-MM-DD；未知留空，不推算固定截止。');
function fields(id, d) {
  switch (id) {
    case 'inbox': return area(d, 'notification', '通知原文', '仅贴合成通知，不贴验证码、卡号、密码或短信链接。') + select(d, 'action', '想接着做什么', ['分类预览', '建案', '流水', '续费', '提醒', '找谁', '防诈', '诉求']);
    case 'bill': return field(d, 'month', '账单月份', 'YYYY-MM') + field(d, 'member', '本机成员代称') + area(d, 'rows', '合成账单文本', '首行：日期,类型,金额；支持七类，每次最多120行。例：2026-12-01,自动续费,25.00', 16000);
    case 'return': return field(d, 'item', '事项或商品') + day(d, 'receivedDate', '收货日期') + field(d, 'windowDays', '凭证明示期限（天）', '不知道可留空；不默认七天。') + field(d, 'termSource', '期限依据', '请摘录合成合同/商家条款；缺依据不计算截止。') + select(d, 'condition', '适用条件核对', ['待核对', '已核对适用', '已核对不适用']);
    case 'renew': return field(d, 'service', '服务名称') + cash(d, 'monthlyFee', '当前月费') + select(d, 'usage', '还用吗', ['经常用', '偶尔用', '不用了']) + select(d, 'decision', '这次选择', ['停', '降', '留']) + cash(d, 'newMonthlyFee', '降档后月费', '只有选择“降”时必填。') + day(d, 'nextDate', '下次扣费日') + select(d, 'closed', '代扣实际状态', ['未关闭', '已自行关闭', '待核对']);
    case 'benefit': return select(d, 'kind', '权益分类', ['优惠券', '积分', '囤货', '储值']) + field(d, 'name', '权益名称') + field(d, 'quantity', '记录数量', '整数；未知留空，不自动填0。') + cash(d, 'balance', '记录金额或余额', '未知留空；积分不自动折算人民币。') + day(d, 'expiryDate', '有效日期') + field(d, 'conditions', '适用范围或门槛') + field(d, 'used', '已用数量（囤货可选）', '整数；只在分类为囤货时用于算剩余，不猜。') + field(d, 'weeklyUse', '每周用量（囤货可选）', '整数；由你填写，系统不估算消费速度。');
    case 'prepaid': return field(d, 'merchant', '商户代称') + select(d, 'kind', '卡片类型', ['储值', '次数', '期限']) + cash(d, 'totalAmount', '合同总额') + cash(d, 'usedAmount', '已使用金额', '未知留空。') + cash(d, 'balance', '商户记录余额', '未知留空，余额不等于必退金额。') + field(d, 'totalUses', '合同总次数', '次数卡必填。') + field(d, 'usedUses', '已用次数', '次数卡必填，可填0。') + day(d, 'expiryDate', '有效日期') + field(d, 'contract', '退款条款或缺口');
    case 'compare': return field(d, 'product', '商品名称') + field(d, 'channelA', '渠道甲名称') + cash(d, 'priceA', '渠道甲标价') + cash(d, 'couponA', '渠道甲确定可用优惠', '空白按未提供优惠处理；不猜平台券。') + field(d, 'channelB', '渠道乙名称') + cash(d, 'priceB', '渠道乙标价') + cash(d, 'couponB', '渠道乙确定可用优惠') + day(d, 'priceDate', '记录日期') + field(d, 'priceSource', '价格来源') + select(d, 'urgent', '是否急用', ['急用', '不急', '待核对']) + field(d, 'priceProtection', '价保条款', '未知留空，不据差价认定价保成立。') + cash(d, 'paidAmount', '我当时的实付（价保用）', '可选；填了才算降幅。') + cash(d, 'currentAmount', '现在同款标价（价保用）', '可选；同款同规格才可比。');
    case 'channel': return select(d, 'category', '问题对象', ['商家售后', '支付退款', '银行争议', '自动续费', '预付卡', '分期息费', '保险退保', '不确定']) + `<div class="field"><label for="scenarioId">从 36 类公开路径里选（可选）</label><select id="scenarioId" name="scenarioId" data-tool-field="scenarioId"><option value="">不选，按关键词匹配</option>${CHANNELS.map(c => `<option value="${esc(c.id)}" ${d.scenarioId === c.id ? 'selected' : ''}>${esc(c.cat)} · ${esc(c.title)}</option>`).join('')}</select><small>目录为公开渠道与材料清单，不代表已受理或可获赔。</small></div>` + field(d, 'query', '具体问题', '填写合成问题，不贴卡号或账户。');
    case 'request': return field(d, 'merchant', '商家或机构代称') + area(d, 'facts', '已核对的经过') + area(d, 'request', '希望的处理方式') + field(d, 'materials', '手边的材料') + cash(d, 'disputeAmount', '争议金额', '无金额可留空；不写成保证追回。') + select(d, 'tone', '沟通语气', ['简洁', '温和', '正式', '坚定']);
    case 'warranty': return field(d, 'device', '设备或商品') + day(d, 'purchaseDate', '凭证起算日') + field(d, 'termMonths', '合同保修月数', '未知留空；不默认12个月。') + field(d, 'evidence', '保修凭证与条款') + field(d, 'notes', '待补信息');
    case 'family': return field(d, 'member', '本机成员代称') + select(d, 'audience', '脱敏受众', ['仅自己', '家人', '客服']) + ['账单', '订阅', '储值卡', '消费权利', '防诈'].map((label, index) => check(d, `scope${index}`, `本次核对${label}`)).join('') + area(d, 'notes', '已知事项（仅合成）', '默认不含健康明细；不读取家庭账户。');
    default: return '';
  }
}
export function renderTool(id, draft = {}) {
  const meta = Object.hasOwn(META, id) ? META[id] : null;
  if (!meta) return '<section class="task-surface"><button type="button" data-tool-back>返回工具目录</button><p class="notice">工具不存在，请返回目录重新选择。</p></section>';
  return `<section class="task-surface"><div class="actions"><button type="button" data-tool-back>返回工具目录</button></div><h2>${meta[0]}</h2><p>${meta[1]}</p><p class="notice">合成示例演练：只在当前会话整理，不连接账户、不抓价、不发送、不保存真实资料。请勿填写真实身份、验证码或完整卡号。</p><form id="tool-form" data-tool-id="${id}" novalidate><div class="field-grid">${fields(id, draft)}</div><p class="error" id="tool-error" role="alert" hidden></p><div class="actions"><button class="primary" type="submit">${meta[2]}</button></div></form><div id="tool-result" aria-live="polite" aria-atomic="true"></div></section>`;
}
function result(title, rows, next) {
  return {ok: true, html: `<section class="task-surface"><h3>${esc(title)}</h3><p class="notice">合成示例结果 · 仅当前会话预览，未保存、未办理。</p><dl class="detail-list">${rows.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><p>${esc(next)}</p></section>`};
}
function bill(values) {
  const month = text(values, 'month', '账单月份');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || Number(month.slice(0, 4)) < 1900) throw new Error('账单月份请填写 YYYY-MM。');
  const member = text(values, 'member', '本机成员代称', false, 40) || '未选择成员';
  const lines = text(values, 'rows', '合成账单文本', true, 16000).split(/\r?\n/).filter(line => line.trim());
  if (lines[0].replace(/^﻿/, '').replace(/，/g, ',').trim() !== '日期,类型,金额') throw new Error('列头应为：日期,类型,金额。不要上传或粘贴真实账单。');
  if (lines.length < 2 || lines.length > 121) throw new Error('请填写1至120行合成账单。');
  const seen = new Set(); const rows = []; let duplicates = 0;
  lines.slice(1).forEach((line, index) => {
    const parts = line.replace(/，/g, ',').split(',').map(part => part.trim());
    if (parts.length !== 3) throw new Error(`第${index + 2}行应为：日期,类型,金额。`);
    const [dayValue, type, raw] = parts;
    if (!date({dayValue}, 'dayValue', `第${index + 2}行日期`) || !dayValue.startsWith(`${month}-`)) throw new Error(`第${index + 2}行日期应属于选择的月份。`);
    if (!TYPES.includes(type)) throw new Error(`第${index + 2}行类型不在七类中：${TYPES.join('、')}。`);
    const amountValue = amount({raw}, 'raw', `第${index + 2}行金额`);
    const key = `${dayValue}/${type}/${amountValue}`;
    if (seen.has(key)) { duplicates++; return; }
    seen.add(key);
    const path = type === '花呗分期' ? '分期案卷待核对' : type === '花呗未还' ? '支付争议事实核对，不认定欠款争议' : type === '退款入账' ? '入账记录待人工核实，不自动计已解决' : '仅分类预览';
    rows.push([`${dayValue} ${type}`, `${moneyText(amountValue)}；${path}`]);
  });
  return result(`${month} 账单分流预览`, [['成员', member], ...rows, ['相同日期/类型/金额', `折叠 ${duplicates} 行疑似重复；不同真实交易也可能相同，保存前应人工逐笔核对。`]], '没有读取文件、导入账本或修改消费案卷。七类仅用于分流，不代表机构已受理。');
}
function inbox(v) {
  const original = text(v, 'notification', '通知原文', true, 3000);
  if (/(验证码|校验码|动态密码|CVV|密码|https?:\/\/|www\.|\d{12,})/i.test(original)) throw new Error('请移除验证码、密码、完整卡号和链接，仅保留合成通知的事项描述。');
  const action = pick(v, 'action', '后续动作', ['分类预览', '建案', '流水', '续费', '提醒', '找谁', '防诈', '诉求']);
  const type = /诈骗|陌生|转账/.test(original) ? '防诈核对' : /续费|代扣|会员/.test(original) ? '续费事项' : /退款|退回|到账/.test(original) ? '退款状态待核对' : /到期|过期|提醒/.test(original) ? '提醒事项' : /支付|扣款|账单/.test(original) ? '流水核对' : '未匹配';
  return result('通知分类预览', [['本地关键词分类', type], ['用户选择', action], ['关联状态', '未查询、未关联任何实际案卷']], type === '未匹配' ? '没有匹配到明确事项，请改写合成内容或自行选择找谁；原文不会存储。' : '分类不是验真。请通过自己打开的官方应用核对，不点击短信链接；没有回执不写已受理。');
}
function returns(v) {
  const item = text(v, 'item', '事项或商品', true, 100);
  const received = date(v, 'receivedDate', '收货日期');
  const days = integer(v, 'windowDays', '凭证明示期限', true);
  const source = text(v, 'termSource', '期限依据', false);
  const condition = pick(v, 'condition', '适用条件核对', ['待核对', '已核对适用', '已核对不适用']);
  let cutoff = '期限待核对；没有足够依据，不倒计时。';
  if (received && days && source && condition === '已核对适用') {
    const end = new Date(received); end.setUTCDate(end.getUTCDate() + days);
    cutoff = `${iso(end)}（仅按输入日起加 ${days} 日的核对参考；起算、节假日及适用品类以条款为准）`;
  }
  return result('退货条件核对', [['事项', item], ['收货日', iso(received)], ['条件', condition], ['依据', source || '待补条款'], ['参考日期', cutoff]], condition === '已核对不适用' ? '不据此推荐退货；可另核对质量问题等适用路径。' : '下一步：核对商家规则与商品状态，再由本人从订单页发起；未提交申请。');
}
function renew(v) {
  const service = text(v, 'service', '服务名称', true, 100);
  const fee = amount(v, 'monthlyFee', '当前月费', {zero: false});
  const usage = pick(v, 'usage', '使用情况', ['经常用', '偶尔用', '不用了']);
  const decision = pick(v, 'decision', '续费选择', ['停', '降', '留']);
  const newFee = amount(v, 'newMonthlyFee', '降档后月费', {optional: decision !== '降'});
  const next = date(v, 'nextDate', '下次扣费日');
  const closed = pick(v, 'closed', '代扣实际状态', ['未关闭', '已自行关闭', '待核对']);
  if (decision === '降' && newFee >= fee) throw new Error('降档后月费应低于当前月费；否则请选择“留”并核对方案。');
  const reference = decision === '停' ? `若停止且未再扣费，未来一个月费用差为 ${moneyText(fee)}；不是实际节省。` : decision === '降' ? `按输入月费，未来一个月费用差为 ${moneyText(fee - newFee)}；不是实际节省。` : '保留当前选择，不记节省。';
  return result('续费选择预览', [['服务', service], ['使用情况', usage], ['选择', decision], ['代扣状态', closed], ['下次扣费', iso(next)], ['条件参考', reference]], '选择不会代解约。请本人核对支付宝设置→支付设置→免密支付/自动扣款及服务订购页；已扣款退款须另行核对，关后仍扣请保留前后凭证。');
}
function benefit(v) {
  const kind = pick(v, 'kind', '权益分类', ['优惠券', '积分', '囤货', '储值']);
  const name = text(v, 'name', '权益名称', true, 100);
  const quantity = integer(v, 'quantity', '记录数量', true, true);
  const balance = amount(v, 'balance', '记录金额或余额', {optional: true});
  const expiry = date(v, 'expiryDate', '有效日期');
  const conditions = text(v, 'conditions', '适用范围或门槛', false);
  if (quantity === null && balance === null) throw new Error('请至少填写数量或记录金额；未知不要填0。');
  const used = integer(v, 'used', '已用数量', true, true);
  const weekly = integer(v, 'weeklyUse', '每周用量', true);
  const rows = [['分类', kind], ['名称', name], ['数量', quantity ?? '未知，未填0'], ['记录金额', balance === null ? '未知，未填0' : moneyText(balance)], ['有效日期', iso(expiry)], ['门槛', conditions || '待核对']];
  let next = '仅记录输入值；积分不自动折现，优惠券须核对范围，储值余额不认定为应退金额。';
  if (kind === '囤货' && quantity !== null && weekly !== null) {
    const left = quantity - (used ?? 0);
    if (left < 0) throw new Error('已用数量不能大于记录数量。');
    const weeks = (left / weekly).toFixed(1);
    rows.push(['剩余数量', String(left)]);
    rows.push(['按你填的用量可撑', weeks + ' 周（估算，不是保质期）']);
    if (balance !== null) rows.push(['每周摊到', moneyText(Number((balance / Math.max(left / weekly, 1)).toFixed(2))) + '（记录金额 ÷ 可撑周数，仅估算）']);
    else rows.push(['每周摊到', '未填记录金额，不估算']);
    next = '剩余与周数是按你填的数量和用量算的算术结果，不是消耗预测；补货前仍要看保质期与实际使用。';
  }
  return result('权益记录预览', rows, next);
}
function prepaid(v) {
  const merchant = text(v, 'merchant', '商户代称', true, 100);
  const kind = pick(v, 'kind', '卡片类型', ['储值', '次数', '期限']);
  const total = amount(v, 'totalAmount', '合同总额', {zero: false});
  const used = amount(v, 'usedAmount', '已使用金额', {optional: true});
  const balance = amount(v, 'balance', '商户记录余额', {optional: true});
  const totalUses = integer(v, 'totalUses', '合同总次数', kind !== '次数');
  const usedUses = integer(v, 'usedUses', '已用次数', kind !== '次数', true);
  if (used !== null && used > total) throw new Error('已使用金额不能大于合同总额，请核对原始记录。');
  if (usedUses !== null && totalUses !== null && usedUses > totalUses) throw new Error('已用次数不能大于合同总次数。');
  if (balance !== null && balance > total) throw new Error('记录余额超过合同总额，请先核对赠送额等差异。');
  const expiry = date(v, 'expiryDate', '有效日期');
  const contract = text(v, 'contract', '退款条款', false);
  const reference = kind === '次数' ? `${moneyText(total * (totalUses - usedUses) / totalUses)}（按次数均分的折算参考）` : used === null ? '已用金额未知，不计算' : `${moneyText(total - used)}（仅合同额减记录已用）`;
  return result('储值卡核对预览', [['商户', merchant], ['类型', kind], ['记录余额', balance === null ? '未知，未填0' : moneyText(balance)], ['未使用部分', reference], ['有效日期', iso(expiry)], ['条款', contract || '缺合同退款条款']], '折算参考不是确定应退或追回金额。保存选择、转资金案卷都不删除原卡；此处仅预览，未执行保存。');
}
function compare(v) {
  const product = text(v, 'product', '商品名称', true, 100);
  const a = text(v, 'channelA', '渠道甲名称', true, 80);
  const b = text(v, 'channelB', '渠道乙名称', true, 80);
  const pa = amount(v, 'priceA', '渠道甲标价', {zero: false});
  const pb = amount(v, 'priceB', '渠道乙标价', {zero: false});
  const ca = amount(v, 'couponA', '渠道甲优惠', {optional: true}) ?? 0;
  const cb = amount(v, 'couponB', '渠道乙优惠', {optional: true}) ?? 0;
  if (ca > pa || cb > pb) throw new Error('确定可用优惠不能超过对应标价。');
  const recordDate = date(v, 'priceDate', '价格记录日期');
  const source = text(v, 'priceSource', '价格来源', false);
  const urgent = pick(v, 'urgent', '急用情况', ['急用', '不急', '待核对']);
  const term = text(v, 'priceProtection', '价保条款', false);
  const netA = Math.round((pa - ca) * 100); const netB = Math.round((pb - cb) * 100);
  const paid = amount(v, 'paidAmount', '当时实付', {optional: true});
  const now = amount(v, 'currentAmount', '现在同款标价', {optional: true});
  const rows = [['商品', product], [a, moneyText(netA / 100)], [b, moneyText(netB / 100)], ['本次价差', `${moneyText(Math.abs(netA - netB) / 100)}；${netA === netB ? '输入到手价相同' : `${netA < netB ? a : b}较低`}，不是实际节省。`], ['日期与来源', `${iso(recordDate)}；${source || '来源待补'}`], ['急用情况', urgent], ['价保', term || '条款未知，不能判断价保成立']];
  let tail = '仅使用输入的两组价格与优惠；没有实时抓价、历史最低价或成交事实，运费等未填费用不在比较内。';
  if (paid !== null && now !== null) {
    if (now >= paid) rows.push(['价保降幅', '当前标价不低于实付，按输入没有可对比的降幅。']);
    else { const drop = paid - now; rows.push(['价保降幅', `${moneyText(drop)}（${((drop / paid) * 100).toFixed(1)}%）`]); rows.push(['能不能申请', '先核对商家价保约定：同款同规格、申请入口与明示时段；本工具不倒计时、不判定必然成立。']); }
    tail = '降幅是按你填的实付与当前标价算的算术结果，不是商家审核结论；没有实时抓价，也不代表可退到差价。';
  }
  return result('输入价格对比', rows, tail);
}
function channel(v) {
  const category = pick(v, 'category', '问题对象', ['商家售后', '支付退款', '银行争议', '自动续费', '预付卡', '分期息费', '保险退保', '不确定']);
  const query = text(v, 'query', '具体问题', true, 500);
  const id = get(v, 'scenarioId');
  const chosen = id ? CHANNELS.find(c => c.id === id) : null;
  if (id && !chosen) return { ok: false, error: '所选场景不在 36 类目录内，请重新选择。' };
  const terms = query.split(/[\s，。、；,;]+/).filter(t => t.length >= 2);
  const hits = chosen ? [chosen] : CHANNELS.map(c => {
    let score = 0;
    for (const k of c.keywords || []) if (query.includes(k)) score += 3;
    if (query.includes(c.title)) score += 5;
    if (c.cue && terms.some(t => c.cue.includes(t))) score += 1;
    if (c.cat && query.includes(c.cat)) score += 1;
    return { c, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map(x => x.c);
  if (hits.length) {
    const cards = hits.map(c => `<section class="channel-card"><h4>${esc(c.cat)} · ${esc(c.title)}</h4><p class="note-line">${esc(c.cue)}</p><dl class="detail-list"><div><dt>先找谁</dt><dd>${esc(c.who)}</dd></div><div><dt>没解决找</dt><dd>${esc(c.backup)}</dd></div><div><dt>带什么材料</dt><dd>${esc((c.materials || []).join('；'))}</dd></div></dl><ol class="channel-steps">${(c.steps || []).map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="hint">${esc(c.note || '')}</p></section>`).join('');
    return { ok: true, html: `<section class="task-surface"><h3>官方路径核对 · ${esc(hits.length)} 条</h3><p class="notice">合成示例结果 · 公开路径与材料清单，不代表已受理、可获赔或保证退回。</p>${cards}<p>路径供本人核实：不代拨、不代提交、不跳转陌生短信链接。号码与规则以官方最新公布为准。</p></section>` };
  }
  const routes = {
    '商家售后': ['订单商家→平台售后', '订单、商品问题、沟通记录', '保留回复，再核对12315适用条件'],
    '支付退款': ['官方交易详情→支付平台官方客服；支付宝95188', '流水证明、退款状态、商家回执', '先区分商家未退与通道处理中，不把审核通过当到账'],
    '银行争议': ['发卡机构官方App或卡背面客服', '仅卡尾号、入账记录、授权情况', '疑似未授权优先通过官方渠道止损；不保证拒付'],
    '自动续费': ['服务订购页→支付宝免密支付/自动扣款管理', '订购条款、扣款前后记录、关闭状态', '停未来扣款和退已扣费用分别处理'],
    '预付卡': ['商户合同→商户官方客服', '合同、充值、消费、余额记录', '被拒后查询当地公开消费投诉渠道，余额不是必退额'],
    '分期息费': ['合同机构官方客服→费用明细', '合同、到账本金、每期还款、费用', '花呗提前结清费用以本人页面为准'],
    '保险退保': ['保险机构/保单服务页；蚂蚁保：我的→全部保单→保障变更→申请退保', '保单条款、签收依据、保费及扣款状态', '不明期限不倒计时；退保与停止扣款分别核实'],
    '不确定': ['先核对合同主体与扣款明细', '商户/机构名称、问题经过', '换词或补主体后再选分类；不要拨陌生短号码']
  };
  const route = routes[category];
  return result('官方路径核对', [['对象', category], ['问题', query], ['先找谁', route[0]], ['准备材料', route[1]], ['未解决后', route[2]]], '未匹配到 36 类具体场景，先按大类核对；换用目录里的标题词更容易命中。路径供本人核实，不代拨、不代提交。');
}
function request(v) {
  const merchant = text(v, 'merchant', '商家或机构代称', true, 100);
  const facts = text(v, 'facts', '已核对的经过', true, 3000);
  const demand = text(v, 'request', '希望的处理方式', true, 1500);
  const materials = text(v, 'materials', '手边的材料', true, 500);
  const dispute = amount(v, 'disputeAmount', '争议金额', {optional: true});
  const tone = pick(v, 'tone', '沟通语气', ['简洁', '温和', '正式', '坚定']);
  const starts = {'简洁':'请核对以下事项。', '温和':'烦请协助核对以下事项。', '正式':'现就以下事项提出核对与处理请求。', '坚定':'请针对以下已述事实给出明确核对结果与处理路径。'};
  const full = `${starts[tone]}对象：${merchant}。经过：${facts}。${dispute === null ? '金额待核对。' : `争议金额：${moneyText(dispute)}，不代表应退金额。`}诉求：${demand}。材料：${materials}。请通过官方渠道回复办理依据及预计回复时间。`;
  const short = `对象：${merchant}；事实：${facts}；诉求：${demand}；材料：${materials}`;
  const chars = Array.from(short);
  const brief = chars.length > 200 ? `${chars.slice(0, 199).join('')}…` : short;
  return result('合成诉求草稿', [['语气', tone], ['全文', full], ['200字内短版', brief]], '请自行核对事实和被截断的短版；没有自动提交、发送或承诺退款。不要加入真实账户或身份资料。');
}
function warranty(v) {
  const device = text(v, 'device', '设备或商品', true, 100);
  const start = date(v, 'purchaseDate', '凭证起算日');
  const months = integer(v, 'termMonths', '合同保修月数', true);
  const evidence = text(v, 'evidence', '保修凭证与条款', false);
  const notes = text(v, 'notes', '待补信息', false);
  let end = '起算日、月数或凭证不足，期限待核对，不倒计时。';
  if (start && months && evidence) {
    const target = new Date(start); const originalDay = target.getUTCDate();
    target.setUTCDate(1); target.setUTCMonth(target.getUTCMonth() + months);
    const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(originalDay, last));
    end = `${iso(target)}（按输入合同月数的参考日期；月末按目标月末，最终以凭证起算规则为准）`;
  }
  return result('保修条件核对', [['设备', device], ['起算日', iso(start)], ['合同月数', months ?? '待核对'], ['凭证', evidence || '待补'], ['参考截止', end], ['其他缺口', notes || '请复核凭证是否完整']], '未默认保修期限，也未认定三包适用或商家已受理；缺依据时请补合成凭证信息。');
}
function family(v) {
  const member = text(v, 'member', '本机成员代称', true, 40);
  const audience = pick(v, 'audience', '脱敏受众', ['仅自己', '家人', '客服']);
  const scopes = ['账单', '订阅', '储值卡', '消费权利', '防诈'].filter((_, index) => checked(v, `scope${index}`));
  if (!scopes.length) throw new Error('请至少选择一项本次核对范围。');
  const notes = text(v, 'notes', '已知事项', false, 3000);
  return result('家庭体检范围预览', [['成员', audience === '仅自己' ? member : '已隐藏成员代称'], ['受众', audience], ['本次范围', scopes.join('、')], ['事项', audience === '仅自己' ? (notes || '没有资料，请在所选范围补录合成记录。') : '备注默认隐藏，分享前逐项复核。'], ['健康资料', '默认不含，不读取任何家庭账户']], scopes.includes('防诈') ? '防诈核对：陌生来电、验证码索取、屏幕共享、远程控制、先付费退款、安全账户、陌生链接、催促转账；出现异常自行核实官方号码。本预览没有发送或生成真实财务报告。' : '下一步可按所选范围补录资料；无数据不捏造结论，不生成健康明细或真实家庭金额。');
}
const RUNNERS = {inbox, bill, return: returns, renew, benefit, prepaid, compare, channel, request, warranty, family};
export function runTool(id, values = {}) {
  try {
    if (!Object.hasOwn(RUNNERS, id)) return {ok: false, error: '工具不存在，请返回工具目录。'};
    return RUNNERS[id](values);
  } catch (error) {
    return {ok: false, error: error instanceof Error ? error.message : '输入未通过核对，请检查字段。'};
  }
}
