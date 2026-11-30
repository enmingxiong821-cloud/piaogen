/* 票根 · 支付宝生态桥（V16.20）
 *
 * 只做四件在浏览器里能做完的事，其余（真实交易查询、订阅消息下发、小程序发布）需要开放平台凭据：
 *   1) 解析支付宝侧入口参数（支付结果页 / 账单 / 小程序 web-view）
 *   2) 把「支付宝账单事实」映射成票根案卷（消费票或资金案卷）
 *   3) 生成回支付宝的深链与订阅提醒模板载荷
 *   4) 生成可粘贴的回执摘要与可发客服的回执卡数据
 *
 * 订阅模板字段名、小程序 appId 支持在设置页配置（本机保存，不上传），
 * 接入开放平台时按申请到的模板对齐。
 *
 * 不代登录、不代提交、不读完整卡号、不调用任何需要密钥的接口。
 */
(function () {
  "use strict";

  // 入口来源白名单：只认这几个，其余一律当普通访问
  const SOURCES = ["alipay", "alipay-mini", "alipay-bill", "alipay-afterpay"];

  // 支付宝账单里的业务类型 → 票根处理方式
  // ticket = 走消费权利案卷；finance = 走资金售后案卷
  const BIZ = {
    refund: { kind: "ticket", label: "退款 / 未收到", tag: "退款" },
    price: { kind: "ticket", label: "价保", tag: "价保" },
    renew: { kind: "finance", type: "renewal", label: "自动续费", tag: "续费" },
    prepaid: { kind: "finance", type: "prepaid", label: "预付卡 / 储值", tag: "预付" },
    installment: { kind: "finance", type: "installment", label: "分期息费", tag: "分期" },
    insurance: { kind: "finance", type: "insurance", label: "保险犹豫期", tag: "保险" },
    payment: { kind: "finance", type: "payment", label: "支付 / 扣款争议", tag: "支付" },
    hubei: { kind: "finance", type: "installment", label: "花呗分期", tag: "花呗" },
    credit: { kind: "finance", type: "payment", label: "花呗未还 / 账单争议", tag: "花呗" }
  };

  // 订阅消息模板的默认字段名（支付宝模板惯例的 thing1/date2/amount3/thing4；
  // 开放平台申请到模板后，可在设置页改成模板里的真实名）
  const TPL_DEFAULT = {
    thing1: "thing1",
    date2: "date2",
    amount3: "amount3",
    thing4: "thing4"
  };

  const STORE_KEY = "piaogen.alipay.config";

  function readStore() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY) || "{}") || {};
    } catch (e) {
      return {};
    }
  }

  function writeStore(patch) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(Object.assign(readStore(), patch)));
      return true;
    } catch (e) {
      return false;
    }
  }

  /** 当前支付宝配置：appId + 模板字段映射，本机保存，不上传 */
  function config() {
    const stored = readStore();
    return {
      appId: clean(stored.appId || window.PG_ALIPAY_APP_ID || "", 32),
      template: Object.assign({}, TPL_DEFAULT, stored.template || {})
    };
  }

  /** 保存本机配置（设置页调用）；不上传，只写 localStorage */
  function writeConfig(patch) {
    const cleanPatch = {
      appId: clean((patch && patch.appId) || "", 32),
      template: Object.assign({}, TPL_DEFAULT, (patch && patch.template) || {})
    };
    return writeStore(cleanPatch);
  }

  const LIMITS = { merchant: 40, product: 60, order: 40, amount: 20, date: 10, biz: 20, code: 12 };

  function clean(value, max) {
    return String(value == null ? "" : value)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, max || 80);
  }

  function parseAmount(raw) {
    const n = Number(String(raw || "").replace(/[^\d.]/g, ""));
    return Number.isFinite(n) && n > 0 && n < 1e8 ? Math.round(n * 100) / 100 : 0;
  }

  function parseDate(raw) {
    const s = clean(raw, 10);
    return /^\d{4}-\d{1,2}-\d{1,2}$/.test(s) ? s : new Date().toISOString().slice(0, 10);
  }

  /** 解析支付宝侧带来的 query。返回 null 表示不是支付宝入口。 */
  function parseEntry(search) {
    const params = new URLSearchParams(search || "");
    const from = clean(params.get("from"), 24);
    if (SOURCES.indexOf(from) < 0) return null;
    const bizRaw = clean(params.get("biz"), LIMITS.biz).toLowerCase();
    const biz = BIZ[bizRaw] ? bizRaw : "refund";
    return {
      from,
      biz,
      kind: BIZ[biz].kind,
      financeType: BIZ[biz].type || null,
      bizLabel: BIZ[biz].label,
      tag: BIZ[biz].tag,
      merchant: clean(params.get("merchant"), LIMITS.merchant),
      product: clean(params.get("product"), LIMITS.product),
      order: clean(params.get("order"), LIMITS.order),
      amount: parseAmount(params.get("amount")),
      date: parseDate(params.get("date")),
      code: clean(params.get("code"), LIMITS.code),
      go: params.get("go") === "1"
    };
  }

  /** 入口事实 → 消费票字段（给 app.js 建案用） */
  function toTicketFields(entry) {
    return {
      merchant: entry.merchant,
      product: entry.product || BIZ[entry.biz].label,
      amount: entry.amount,
      date: entry.date,
      orderNo: entry.order,
      channel: "alipay",
      source: "alipay",
      biz: entry.biz,
      bizLabel: BIZ[entry.biz].label
    };
  }

  /** 入口事实 → 资金案卷表单预填 */
  function toFinancePrefill(entry) {
    const prefill = {
      merchant: entry.merchant,
      amount: entry.amount ? String(entry.amount) : "",
      date: entry.date,
      orderNo: entry.order,
      channel: "alipay",
      notes: `来自支付宝${entry.from === "alipay-bill" ? "账单" : "入口"}：${BIZ[entry.biz].label}${entry.order ? ` · 订单 ${entry.order}` : ""}`
    };
    if (entry.biz === "renew") prefill.notice = "不确定";
    if (entry.biz === "insurance") prefill.signedDate = entry.date;
    return prefill;
  }

  /** 回到支付宝：小程序深链（需在开放平台配好 appId 与页面，可在此配置本机 appId） */
  function deepLink(opts) {
    const o = opts || {};
    const appId = clean(o.appId || config().appId || "", 32);
    if (!appId) return { ok: false, reason: "未配置小程序 appId，可在设置 → 支付宝配置里填", url: "" };
    const page = clean(o.page || "pages/index/index", 80);
    const q = o.query && typeof o.query === "object"
      ? Object.keys(o.query).map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(o.query[k])}`).join("&")
      : clean(o.query, 200);
    return {
      ok: true,
      url: `alipays://platformapi/startapp?appId=${encodeURIComponent(appId)}&page=${encodeURIComponent(page)}${q ? `&query=${encodeURIComponent(q)}` : ""}`
    };
  }

  /** 订阅消息模板载荷（字段名按开放平台申请到的模板改，可在设置页配置） */
  function subscribePayload(ticket) {
    const t = ticket || {};
    const tpl = config().template;
    const nearest = Array.isArray(t.windows) && t.windows.length
      ? t.windows.reduce((a, b) => ((a && a.daysLeft <= b.daysLeft) ? a : b))
      : null;
    const data = {};
    data[tpl.thing1 || TPL_DEFAULT.thing1] = { value: clean(t.product || t.merchant || "票根提醒", 20) };
    data[tpl.date2 || TPL_DEFAULT.date2] = { value: nearest && nearest.date ? clean(nearest.date, 10) : clean(t.date, 10) };
    data[tpl.amount3 || TPL_DEFAULT.amount3] = { value: t.amount ? String(t.amount) : "待确认" };
    data[tpl.thing4 || TPL_DEFAULT.thing4] = { value: "点开看还能不能退、要不要关" };
    return {
      templateHint: "字段名按当前模板映射；接入开放平台后需在设置页改成申请到的模板真实字段名",
      templateId: readStore().templateId || "待申请",
      data
    };
  }

  /** 回执摘要：用户拿这份去支付宝客服 / 商家对话里贴 */
  function receiptText(ticket, caseId) {
    const t = ticket || {};
    const lines = [
      `票根回执 · 案卷 ${clean(caseId, 24) || "待生成"}`,
      `商家：${clean(t.merchant, 40) || "待确认"}`,
      `商品/服务：${clean(t.product, 60) || "待确认"}`,
      `金额：${t.amount ? `¥${t.amount}` : "待确认"}`,
      `购买/扣款日期：${clean(t.date, 10) || "待确认"}`,
      t.orderNo ? `原订单号：${clean(t.orderNo, 40)}` : "",
      `状态：${clean(t.result && t.result.status, 20) || "处理中"}`,
      "说明：本回执由票根在本机生成，未上传服务器，不代表平台结论。"
    ];
    return lines.filter(Boolean).join("\n");
  }

  /**
   * 回执卡数据：发支付宝客服时贴一张图比贴一段文字更省事。
   * 返回结构化字段，由 app.js 用 canvas 画成图片下载；不上传、不存图。
   */
  function receiptCard(ticket, caseId) {
    const t = ticket || {};
    const wins = Array.isArray(t.windows) ? t.windows : [];
    const nearest = wins.length
      ? wins.reduce((a, b) => ((a && a.daysLeft !== null && b.daysLeft !== null && a.daysLeft <= b.daysLeft) ? a : b))
      : null;
    return {
      title: `票根回执 · 案卷 ${clean(caseId, 24) || "待生成"}`,
      merchant: clean(t.merchant, 40) || "待确认",
      product: clean(t.product, 60) || "待确认",
      amount: t.amount ? String(t.amount) : "待确认",
      date: clean(t.date, 10) || "待确认",
      orderNo: clean(t.orderNo, 40) || "",
      status: clean(t.result && t.result.status, 20) || "处理中",
      right: nearest ? `${nearest.label} · ${nearest.daysLeft === null ? "天数待确认" : "还剩 " + nearest.daysLeft + " 天"}` : "暂无临近窗口",
      note: "本回执由票根在本机生成，未上传服务器，不代表平台结论。"
    };
  }

  /** 小程序 web-view 地址：把支付宝侧参数透传进 H5 */
  function miniUrl(base, options) {
    const o = options || {};
    const u = new URL(base);
    u.searchParams.set("from", "alipay-mini");
    ["biz", "order", "merchant", "product", "amount", "date"].forEach((k) => {
      if (o[k]) u.searchParams.set(k, clean(o[k], LIMITS[k] || 40));
    });
    return u.toString();
  }

  const api = {
    SOURCES, BIZ, TPL_DEFAULT,
    parseEntry, toTicketFields, toFinancePrefill, deepLink, subscribePayload,
    receiptText, receiptCard, config, writeConfig,
    miniUrl
  };
  if (typeof window !== "undefined") window.PGAlipayBridge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();