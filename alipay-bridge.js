/* 票根 · 支付宝生态桥（V16.19）
 *
 * 只做四件在浏览器里能做完的事，其余（真实交易查询、订阅消息下发、小程序发布）需要开放平台凭据：
 *   1) 解析支付宝侧入口参数（支付结果页 / 账单 / 小程序 web-view）
 *   2) 把「支付宝账单事实」映射成票根案卷（消费票或资金案卷）
 *   3) 生成回支付宝的深链与订阅提醒模板载荷
 *   4) 生成可粘贴的回执摘要（回执回流到支付宝侧对话或客服）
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
    payment: { kind: "finance", type: "payment", label: "支付 / 扣款争议", tag: "支付" }
  };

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

  /** 回到支付宝：小程序深链（需在开放平台配好 appId 与页面） */
  function deepLink(opts) {
    const o = opts || {};
    const appId = clean(o.appId || (typeof window !== "undefined" && window.PG_ALIPAY_APP_ID) || "", 32);
    if (!appId) return { ok: false, reason: "未配置小程序 appId", url: "" };
    const page = clean(o.page || "pages/index/index", 80);
    const q = o.query && typeof o.query === "object"
      ? Object.keys(o.query).map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(o.query[k])}`).join("&")
      : clean(o.query, 200);
    return {
      ok: true,
      url: `alipays://platformapi/startapp?appId=${encodeURIComponent(appId)}&page=${encodeURIComponent(page)}${q ? `&query=${encodeURIComponent(q)}` : ""}`
    };
  }

  /** 订阅消息模板载荷（字段名按开放平台申请到的模板改；这里给形状） */
  function subscribePayload(ticket) {
    const t = ticket || {};
    const nearest = Array.isArray(t.windows) && t.windows.length
      ? t.windows.reduce((a, b) => ((a && a.daysLeft <= b.daysLeft) ? a : b))
      : null;
    return {
      templateHint: "订阅消息模板需在支付宝开放平台申请，字段名以模板为准",
      data: {
        thing1: { value: clean(t.product || t.merchant || "票根提醒", 20) },
        date2: { value: nearest && nearest.date ? clean(nearest.date, 10) : clean(t.date, 10) },
        amount3: { value: t.amount ? String(t.amount) : "待确认" },
        thing4: { value: "点开看还能不能退、要不要关" }
      }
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

  const api = { SOURCES, BIZ, parseEntry, toTicketFields, toFinancePrefill, deepLink, subscribePayload, receiptText, miniUrl };
  if (typeof window !== "undefined") window.PGAlipayBridge = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();