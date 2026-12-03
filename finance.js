/**
 * R3 合成资金表单契约（无依赖、无网络、无存储、无 DOM 监听）。
 * FINANCE_TYPES: {id,name}[]；renderFinance(typeId,draft={}) => 表单内部 HTML，
 * 父级包裹 <form id="finance-form">，控制类型切换、提交及会话草稿。
 * validateFinance(typeId,values) => {ok,error?,summary?}；values 为对象或 FormData。
 * summary 是纯文本，父级必须转义后展示；不会表示保存、受理、到账或已解决。
 * 预留 #finance-error.error[hidden][role=alert]、#finance-result[aria-live]。
 * 日期未知可空；evidenceReady 仅表示已备好，不代表上传、核验或实际办理。
 */
export const FINANCE_TYPES = Object.freeze([
  {id: 'payment', name: '支付/退款争议'},
  {id: 'card', name: '银行卡/信用卡争议'},
  {id: 'renew', name: '自动续费'},
  {id: 'prepaid', name: '预付卡'},
  {id: 'installment', name: '分期息费'},
  {id: 'insurance', name: '保险犹豫期/退保'}
].map(item => Object.freeze(item)));

const SOURCES = ['手动填写', '订单截图', '电子发票', '保单/合同', '账单CSV', '合成示例'];
const UNKNOWN = new Set(['', '未知', '不确定', '待核对', 'unknown']);
const MAX_MONEY = 999999999.99;
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const get = (values, name) => String((typeof values?.get === 'function' ? values.get(name) : values?.[name]) ?? '').trim();
const isChecked = (values, name) => ['true', 'on', '1', 'yes'].includes(get(values, name));
const currency = value => `${value.toFixed(2)} 元`;
function text(values, name, label, required = false, max = 500) {
  const value = get(values, name);
  if (required && !value) throw new Error(`请填写${label}。`);
  if (value.length > max) throw new Error(`${label}请控制在 ${max} 字以内。`);
  return value;
}
function pick(values, name, label, options, optional = false) {
  const value = get(values, name);
  if (optional && !value) return '待核对';
  if (!options.includes(value)) throw new Error(`请选择${label}。`);
  return value;
}
function money(values, name, label, {optional = false, positive = false} = {}) {
  const value = get(values, name);
  if (optional && UNKNOWN.has(value)) return null;
  if (!/^\d{1,9}(?:\.\d{1,2})?$/.test(value) || Number(value) > MAX_MONEY || (positive && Number(value) <= 0)) throw new Error(`${label}应为${positive ? '大于0的' : '非负'}金额，最多两位小数。`);
  return Number(value);
}
function integer(values, name, label, optional = false, zero = false) {
  const raw = get(values, name);
  if (optional && UNKNOWN.has(raw)) return null;
  if (!/^\d{1,5}$/.test(raw) || Number(raw) < (zero ? 0 : 1)) throw new Error(`${label}应为${zero ? '非负' : '正'}整数。`);
  return Number(raw);
}
function date(values, name, label) {
  const raw = get(values, name);
  if (UNKNOWN.has(raw)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${label}请用 YYYY-MM-DD，未知可留空。`);
  const parsed = new Date(`${raw}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw || Number(raw.slice(0, 4)) < 1900) throw new Error(`${label}不是有效日期。`);
  return parsed;
}
const iso = value => value ? value.toISOString().slice(0, 10) : '待核对';
function input(draft, name, label, hint = '', numeric = false) {
  return `<label class="field"><span>${esc(label)}</span><input name="${name}" type="text" value="${esc(get(draft, name))}" maxlength="500"${numeric ? ' inputmode="decimal"' : ''}>${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
}
function select(draft, name, label, options) {
  const value = get(draft, name);
  return `<label class="field"><span>${esc(label)}</span><select name="${name}"><option value="">请选择</option>${options.map(item => `<option value="${esc(item)}"${value === item ? ' selected' : ''}>${esc(item)}</option>`).join('')}</select></label>`;
}
const cash = (d, n, l, hint = '') => input(d, n, l, hint || '仅合成金额，最多两位小数。', true);
const day = (d, n, l) => input(d, n, l, 'YYYY-MM-DD；未知留空，期限待核对。');
function specific(typeId, d) {
  switch (typeId) {
    case 'payment': return select(d, 'reason', '争议原因', ['未收到', '不符', '重复扣款', '退款未到', '金额不符', '其他']) + input(d, 'orderRef', '合成订单代称（可选）', '不要填真实完整订单号。') + cash(d, 'refundedAmount', '已核实退款记录金额（可选）', '超过争议额时保留并提示核对，不自动截断或计入已解决。') + select(d, 'refundStatus', '退款状态', ['未申请', '审核中', '退款中', '称已退待核对', '本人已核实到账', '未知']);
    case 'card': return input(d, 'cardLast4', '卡尾号（仅4位数字）', '禁止完整卡号、CVV、卡照片、验证码或密码。') + day(d, 'postedDate', '入账日期') + select(d, 'authorized', '是否本人授权', ['是', '否', '不确定']) + input(d, 'reason', '争议原因') + input(d, 'policeRef', '合成报警记录代称（可选）');
    case 'renew': return input(d, 'serviceName', '服务名称') + select(d, 'cycle', '扣款周期', ['月', '季', '年', '其他', '未知']) + day(d, 'discoveredDate', '首次发现日期') + day(d, 'nextChargeDate', '下次扣费日期') + day(d, 'reminderDate', '提醒日期') + cash(d, 'reminderAmount', '提醒金额（可选）') + input(d, 'reminderChannel', '提醒渠道（可选）', '无法核实可填未知。') + select(d, 'closedStatus', '关闭状态', ['未关闭', '已自行关闭', '待核对']) + input(d, 'unusedMonths', '未使用月数（可选）', '非负整数，不据此保证按月退款。') + cash(d, 'beforeCharge', '关闭前扣款（可选）') + cash(d, 'afterCharge', '关闭后扣款（可选）');
    case 'prepaid': return select(d, 'cardKind', '预付类型', ['储值', '次数', '期限']) + cash(d, 'totalAmount', '合同总额') + cash(d, 'usedAmount', '已用金额（可选）') + cash(d, 'balance', '商户记录余额（可选）', '未知留空；余额不是必退额。') + input(d, 'totalUses', '合同总次数', '次数类必填正整数。') + input(d, 'usedUses', '已用次数', '次数类必填非负整数。') + day(d, 'expiryDate', '到期日期') + input(d, 'reason', '申请退款/停业原因') + input(d, 'contractTerms', '退款条款（可选）');
    case 'installment': return input(d, 'contractRef', '合成合同代称') + cash(d, 'principal', '实际到账本金') + input(d, 'periods', '分期期数', '必须为正整数。') + cash(d, 'paymentPerPeriod', '每期应还') + cash(d, 'upfrontFee', '一次费用（可选）') + input(d, 'disclosedApr', '合同披露年化（可选，%）', '仅记录合同披露值，不判断合法性。');
    case 'insurance': return input(d, 'policyKind', '险种') + input(d, 'policyLast4', '保单尾号（可选，仅4位）', '不要填写完整保单号或证件号。') + cash(d, 'premium', '记录保费') + day(d, 'signedDate', '实际签收日') + input(d, 'coolingDays', '合同明示犹豫期天数（可选）', '未知留空，不统一按15天。') + input(d, 'termSource', '合同期限条款来源（可选）') + day(d, 'manualDeadline', '合同或机构明示截止（可选）') + select(d, 'debitStatus', '扣款状态', ['仍在扣款', '已自行停扣', '待核对']);
    default: return '';
  }
}
export function renderFinance(typeId, draft = {}) {
  const type = FINANCE_TYPES.find(item => item.id === typeId);
  if (!type) return '<p class="notice">请选择有效的资金问题类型。</p><p class="error" id="finance-error" role="alert" hidden></p><div id="finance-result" aria-live="polite"></div>';
  return `<p class="notice">合成示例演练 · ${esc(type.name)}。只填已核实的合成信息，不要填写完整卡号、CVV、密码、验证码或真实身份。不会连接账户、上传文件或持久保存。</p><div class="field-grid">${input(draft, 'institution', '机构/商户代称')}${cash(draft, 'disputeAmount', '争议金额', '必填且大于0；不等于预计可追回或确认解决金额。')}${day(draft, 'transactionDate', '交易日期')}${input(draft, 'channel', '交易渠道（可选）')}${specific(typeId, draft)}${input(draft, 'member', '本机成员代称（可选）')}${input(draft, 'handler', '办理人代称（可选）')}${select(draft, 'source', '信息来源（可选）', SOURCES)}${input(draft, 'deadlineBasis', '截止依据（可选）', '没有公开或合同依据，不倒计时。')}<label class="field"><span>备注（仅合成，可选）</span><textarea name="notes" rows="3" maxlength="1500">${esc(get(draft, 'notes'))}</textarea></label><label class="field"><span><input name="evidenceReady" type="checkbox" value="on"${isChecked(draft, 'evidenceReady') ? ' checked' : ''}> 我已备好证据（仅标记，不表示上传或验真）</span></label></div><p class="error" id="finance-error" role="alert" hidden></p><div class="actions"><button class="primary" type="submit">核对会话摘要</button></div><div id="finance-result" aria-live="polite" aria-atomic="true"></div>`;
}
function payment(v, dispute) {
  const reason = pick(v, 'reason', '争议原因', ['未收到', '不符', '重复扣款', '退款未到', '金额不符', '其他']);
  const order = text(v, 'orderRef', '合成订单代称');
  const refunded = money(v, 'refundedAmount', '退款记录金额', {optional: true});
  const status = pick(v, 'refundStatus', '退款状态', ['未申请', '审核中', '退款中', '称已退待核对', '本人已核实到账', '未知']);
  return [`原因：${reason}；订单：${order || '未填'}；状态：${status}。`, `退款记录：${refunded === null ? '待核对' : currency(refunded)}。${refunded !== null && refunded > dispute ? '记录退款超过争议金额，保留输入，请核对分笔、费用或重复记录；未截断。' : ''}`, '路径：本人从官方交易详情核对退款与流水证明；支付宝官方客服95188；商家争议再核对12315适用条件。没有回执不写已受理。即使选择已核实到账，本摘要也不计确认解决金额。'];
}
function card(v) {
  const last4 = text(v, 'cardLast4', '卡尾号', true);
  if (!/^\d{4}$/.test(last4)) throw new Error('卡尾号只允许4位数字；请不要填写完整卡号。');
  const posted = date(v, 'postedDate', '入账日期');
  const authorized = pick(v, 'authorized', '授权情况', ['是', '否', '不确定']);
  const reason = text(v, 'reason', '争议原因', true);
  const police = text(v, 'policeRef', '合成报警记录代称');
  return [`卡尾号：${last4}；入账：${iso(posted)}；本人授权：${authorized}；原因：${reason}。`, `报警记录：${police || '未填'}。`, authorized === '否' ? '优先止损：本人通过发卡机构官方App或卡背面客服核对挂失/冻结及争议流程；必要时通过官方渠道报警。不向来电人提供验证码。' : '路径：发卡机构官方App或卡背面客服电话核对。', '截止以机构通知为准，不保证拒付，不收卡片照片。'];
}
function renew(v) {
  const service = text(v, 'serviceName', '服务名称', true);
  const cycle = pick(v, 'cycle', '扣款周期', ['月', '季', '年', '其他', '未知']);
  const discovered = date(v, 'discoveredDate', '首次发现日期');
  const next = date(v, 'nextChargeDate', '下次扣费日期');
  const reminder = date(v, 'reminderDate', '提醒日期');
  const reminderAmount = money(v, 'reminderAmount', '提醒金额', {optional: true});
  const reminderChannel = text(v, 'reminderChannel', '提醒渠道');
  const closed = pick(v, 'closedStatus', '关闭状态', ['未关闭', '已自行关闭', '待核对']);
  const unused = integer(v, 'unusedMonths', '未使用月数', true, true);
  const before = money(v, 'beforeCharge', '关闭前扣款', {optional: true});
  const after = money(v, 'afterCharge', '关闭后扣款', {optional: true});
  return [`服务：${service}；周期：${cycle}；首次发现：${iso(discovered)}；下次扣费：${iso(next)}。`, `提醒三要素：日期${iso(reminder)} / 金额${reminderAmount === null ? '待核对' : currency(reminderAmount)} / 渠道${reminderChannel || '待核对'}。`, `关闭状态：${closed}；未用月数：${unused ?? '待核对'}；关闭前${before === null ? '待核对' : currency(before)}；关闭后${after === null ? '待核对' : currency(after)}。`, '两条路径：停止未来扣款→本人核对服务订购页及支付宝设置→支付设置→免密支付/自动扣款；申请已扣退款→另核对条款与凭证。日期未知不推下一扣款日；关闭选择不等于已解约。'];
}
function prepaid(v) {
  const kind = pick(v, 'cardKind', '预付类型', ['储值', '次数', '期限']);
  const totalUses = integer(v, 'totalUses', '合同总次数', kind !== '次数');
  const usedUses = integer(v, 'usedUses', '已用次数', kind !== '次数', true);
  if (totalUses !== null && usedUses !== null && usedUses > totalUses) throw new Error('已用次数不能大于合同总次数，请核对后重试。');
  const total = money(v, 'totalAmount', '合同总额', {positive: true});
  const used = money(v, 'usedAmount', '已用金额', {optional: true});
  const balance = money(v, 'balance', '商户记录余额', {optional: true});
  if (used !== null && used > total) throw new Error('已用金额不能大于合同总额。');
  const expiry = date(v, 'expiryDate', '到期日期');
  const reason = text(v, 'reason', '退款/停业原因', true);
  const terms = text(v, 'contractTerms', '退款条款');
  const reference = kind === '次数' ? `${currency(total * (totalUses - usedUses) / totalUses)}，仅按次数均分折算参考` : used === null ? '已用金额不明，不折算' : `${currency(total - used)}，仅合同总额减已用金额`;
  return [`类型：${kind}；合同总额：${currency(total)}；记录余额：${balance === null ? '未知，未填0' : currency(balance)}。${balance !== null && balance > total ? '余额超过合同总额，请另核对赠送额等差异。' : ''}`, `次数：${usedUses ?? '待核对'}/${totalUses ?? '待核对'}；到期：${iso(expiry)}；未使用部分：${reference}。`, `原因：${reason}；条款：${terms || '待补合同依据'}。`, '路径：商户合同→商户官方客服→当地公开消费投诉渠道。余额与折算参考不直接认定应退或追回金额，缺合同不下确定结论；转案不删除原卡。'];
}
function installment(v) {
  const contract = text(v, 'contractRef', '合成合同代称', true);
  const principal = money(v, 'principal', '实际到账本金', {positive: true});
  const periods = integer(v, 'periods', '分期期数');
  const each = money(v, 'paymentPerPeriod', '每期应还', {positive: true});
  const fee = money(v, 'upfrontFee', '一次费用', {optional: true}) ?? 0;
  const aprRaw = get(v, 'disclosedApr');
  if (!UNKNOWN.has(aprRaw) && (!/^\d{1,4}(?:\.\d{1,4})?$/.test(aprRaw) || Number(aprRaw) > 1000)) throw new Error('披露年化请填写0至1000的百分数，未知可留空。');
  const total = Math.round((each * periods + fee) * 100) / 100;
  const difference = Math.round((total - principal) * 100) / 100;
  return [`合同：${contract}；实际到账本金：${currency(principal)}；期数：${periods}；每期：${currency(each)}；一次费用：${currency(fee)}。`, `按输入等额还款合计：${currency(total)}；与到账本金差：${currency(difference)}（数学核对，不等于利息或实际损失）。${total < principal ? '还款合计低于本金，现金流不一致，请核对减免、尾款或遗漏项。' : ''}`, `合同披露年化：${UNKNOWN.has(aprRaw) ? '待核对' : `${aprRaw}%`}；未估算真实年化，未判断费用合法性。`, '路径：合同机构官方客服→合同及费用明细。花呗提前结清费用以本人页面为准；金额口径不一致先核对，不作确定性金融或法律结论。'];
}
function insurance(v) {
  const kind = text(v, 'policyKind', '险种', true);
  const last = text(v, 'policyLast4', '保单尾号');
  if (last && !/^\d{4}$/.test(last)) throw new Error('保单尾号仅允许4位数字或留空，不收完整保单号。');
  const premium = money(v, 'premium', '记录保费', {positive: true});
  const signed = date(v, 'signedDate', '实际签收日');
  const days = integer(v, 'coolingDays', '合同明示犹豫期天数', true);
  const source = text(v, 'termSource', '合同期限来源');
  const manual = date(v, 'manualDeadline', '明示截止');
  const debit = pick(v, 'debitStatus', '扣款状态', ['仍在扣款', '已自行停扣', '待核对']);
  if (manual && signed && manual < signed) throw new Error('明示截止早于实际签收日，请核对条款与日期。');
  let cutoff = '期限待核对；无签收日或条款，不倒计时。';
  if (signed && days && source) {
    const end = new Date(signed); end.setUTCDate(end.getUTCDate() + days);
    cutoff = `${iso(end)}（仅按签收日起加合同明示${days}天的核对参考，起算规则以条款为准）`;
  }
  if (manual) cutoff += `；手填明示截止：${iso(manual)}${source ? '，待本人再核条款' : '，尚缺来源，不作有效期限结论'}`;
  return [`险种：${kind}；保单尾号：${last || '未填'}；保费：${currency(premium)}；签收：${iso(signed)}。`, `合同明示天数：${days ?? '未知'}；来源：${source || '待补'}；${cutoff}`, `扣款状态：${debit}。退保申请与停止后续扣款分别核实，退保不等于已停扣。`, '路径：保险机构或保单服务页；蚂蚁保：我的→全部保单→保障变更→申请退保，供本人核实。没有统一15天，不保证全额退保。'];
}
const VALIDATORS = {payment, card, renew, prepaid, installment, insurance};
export function validateFinance(typeId, values = {}) {
  try {
    const type = FINANCE_TYPES.find(item => item.id === typeId);
    if (!type) return {ok: false, error: '请选择有效的资金问题类型。'};
    const institution = text(values, 'institution', '机构/商户代称', true, 100);
    const dispute = money(values, 'disputeAmount', '争议金额', {positive: true});
    const transaction = date(values, 'transactionDate', '交易日期');
    const channel = text(values, 'channel', '交易渠道');
    const member = text(values, 'member', '成员代称', false, 40);
    const handler = text(values, 'handler', '办理人代称', false, 40);
    const source = pick(values, 'source', '信息来源', SOURCES, true);
    const basis = text(values, 'deadlineBasis', '截止依据');
    const notes = text(values, 'notes', '备注', false, 1500);
    const details = VALIDATORS[typeId](values, dispute);
    return {ok: true, summary: [
      `合成示例会话摘要｜${type.name}｜未保存、未提交、未受理。`,
      `机构/商户：${institution}；争议金额：${currency(dispute)}；预计可追回：未评估；确认解决金额：未记录。`,
      `交易日期：${iso(transaction)}；交易渠道：${channel || '待核对'}；来源：${source}。`,
      ...details,
      `成员：${member || '未填'}；办理人：${handler || '未填'}；截止依据：${basis || '待核对，无依据不倒计时'}。`,
      `证据：${isChecked(values, 'evidenceReady') ? '我已备好（仅自报标记，未上传、未核验）' : '尚未标记备好，不阻止整理草稿'}。`,
      notes ? `备注：${notes}` : '',
      '没有上传证据、代登录、代提交、代解约或代收款。退款中不计到账；本预览不改变任何确认解决金额。'
    ].filter(Boolean).join('\n')};
  } catch (error) {
    return {ok: false, error: error instanceof Error ? error.message : '输入未通过核对，请检查字段。'};
  }
}
