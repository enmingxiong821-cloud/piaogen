const DEFAULT_URL = "https://enmingxiong821-cloud.github.io/piaogen/?from=alipay-mini";

// 只有填入审核通过的订阅消息模板 ID 才会真正请求订阅；留空时什么都不做。
const REMINDER_TEMPLATE_ID = "";
const LAST_URL_KEY = "piaogen.lastUrl";

function readStorage(key, fallback) {
  try {
    const res = my.getStorageSync({ key });
    return res && res.data != null ? res.data : fallback;
  } catch (e) {
    return fallback;
  }
}

function writeStorage(key, data) {
  try {
    my.setStorageSync({ key, data });
  } catch (e) {
    // 拿不到存储权限时按无缓存处理，不影响打开页面。
  }
}

function safeSystemInfo() {
  try {
    if (my.getSystemInfoSync) return my.getSystemInfoSync() || {};
    if (my.getSystemInfo) {
      let info = null;
      // 同步 API 缺失时退回异步，但 onLoad 不等它，避免白屏。
      my.getSystemInfo({ success: (res) => { info = res; } });
      return info || {};
    }
  } catch (e) {}
  return {};
}

Page({
  data: {
    url: DEFAULT_URL
  },

  onLoad(query) {
    query = query || {};
    const raw = query.url ? decodeURIComponent(query.url) : "";
    // 只接受 https 链接；不接受 file、javascript、data 等协议。
    const picked = /^https:\/\//i.test(raw) ? raw : (readStorage(LAST_URL_KEY, "") || DEFAULT_URL);
    let url = /^https:\/\//i.test(picked) ? picked : DEFAULT_URL;
    // test=1 直达真人测试台（票根内置 ?test=1 契约）；url 参数场景不叠加。
    const wantsTest = query.test === "1" && !raw;
    if (wantsTest && !/[?&]test=1/.test(url)) {
      url = `${url}${url.includes("?") ? "&" : "?"}test=1`;
    }
    writeStorage(LAST_URL_KEY, url);

    // 只取与界面有关的系统信息；不读账号、手机号、位置、通讯录。
    const sys = safeSystemInfo();
    const dark = /dark/i.test(String(sys.theme || ""));
    url = this.withEntry(url, query);
    const finalUrl = this.withHints(url, { dark, platform: sys.platform || "" });
    this.setData({ url: finalUrl });
    try {
      if (my.setNavigationBar) my.setNavigationBar({ title: "票根" });
    } catch (e) {}
    // 老基础库没有 web-view 时提示，而不是白屏。
    try {
      if (my.canIUse && !my.canIUse("web-view")) {
        my.alert({ title: "需要新版支付宝", content: "当前支付宝版本较旧，无法打开内嵌网页。请升级支付宝后重试。" });
      }
    } catch (e) {}
  },

  // 支付宝侧（卡包/账单/消息）跳到本页时带 biz/order/amount 等，原样透传给 H5 建案。
  // 只放行白名单字段，长度与 H5 端一致，不做任何签名或登录态透传。
  withEntry(url, query) {
    const ALLOW = { biz: 20, order: 40, merchant: 40, product: 60, amount: 20, date: 10 };
    const parts = [];
    Object.keys(ALLOW).forEach((k) => {
      const v = query && query[k] != null ? String(query[k]).trim().slice(0, ALLOW[k]) : "";
      if (v) parts.push(`${k}=${encodeURIComponent(v)}`);
    });
    if (!parts.length) return url;
    const join = url.includes("?") ? "&" : "?";
    return `${url}${join}from=alipay-mini&${parts.join("&")}`;
  },

  withHints(url, hints) {
    const join = url.includes("?") ? "&" : "?";
    const parts = ["mini=alipay"];
    if (hints.dark) parts.push("theme=dark");
    if (hints.platform) parts.push(`platform=${encodeURIComponent(String(hints.platform).toLowerCase())}`);
    if (/[?&]mini=/.test(url)) return url;
    return `${url}${join}${parts.join("&")}`;
  },

  onMessage(event) {
    const detail = (event && event.detail) || {};
    // 壳不处理业务数据，只响应网页里用户明确点下的动作。
    if (detail.type === "subscribe-reminder") this.requestReminder();
    if (detail.type === "back-to-alipay") {
      try { my.navigateBack({ delta: 1 }); } catch (e) { console.log("piaogen: 无法返回上一页"); }
    }
  },

  requestReminder() {
    if (!REMINDER_TEMPLATE_ID) {
      console.log("piaogen: 未配置订阅消息模板，跳过");
      return;
    }
    try {
      my.requestSubscribeMessage({
        entityIds: [REMINDER_TEMPLATE_ID],
        success: (res) => console.log("piaogen: 订阅结果", res && res.behavior),
        fail: (err) => console.log("piaogen: 订阅失败", err && err.error)
      });
    } catch (e) {
      console.log("piaogen: 当前基础库不支持订阅消息");
    }
  },

  // 用户点壳层「分享」按钮：直接分享 PWA 链接，不经过 web-view。
  onShareAppMessage() {
    return {
      title: "票根 · 付款之后，权利开始计时",
      desc: "还能退的货、还能追回的钱、还能关的续费，办成一宗有证据、有路径、有回执的案卷。",
      path: `pages/index/index?test=1`
    };
  }
});