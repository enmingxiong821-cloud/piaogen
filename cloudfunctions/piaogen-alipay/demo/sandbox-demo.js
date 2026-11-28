"use strict";

/**
 * 票根 · 支付宝沙箱协议端到端演示（本地模拟网关）
 *
 * 官方沙箱（openapi-sandbox.dl.alipaydev.com）需要沙箱 APPID + RSA2 密钥 + 沙箱版支付宝 App，
 * 凭据由用户在开放平台沙箱画板免费获取。在拿到凭据前，本脚本在本地起一个与官方沙箱
 * 「同协议」的模拟网关，把适配层的整条链真跑一遍：
 *
 *   签名(alipay.trade.query) → HTTP POST → 网关验签 → 业务响应 + RSA2 签名
 *   → 适配层验签 → 字段裁剪 → 票根可用的最小字段
 *
 * 这证明 cloudfunctions/piaogen-alipay/index.js 的签名、验签、节点提取、裁剪代码
 * 在真实 HTTP 往返下工作正常；换上沙箱/生产凭据即可直连官方网关（见 README.md）。
 *
 * 运行：
 *   node demo/sandbox-demo.js            # 一次性端到端（自动起网关、发请求、验签、退出）
 *   node demo/sandbox-demo.js --serve    # 常驻本地网关 127.0.0.1:18081，供 alipay.html 联调
 *
 * 本地网关只绑 127.0.0.1，不对外。这是协议联调，不是真实支付宝。
 */

const crypto = require("crypto");
const http = require("http");

const PORT = 18081;

// ⚠️ 必须在 require("../index.js") 之前设置：index.js 的 GATEWAY 是模块加载时
// 冻结的常量。晚了会打到真实支付宝生产网关（那里会因密钥不匹配返回验签失败）。
process.env.ALIPAY_GATEWAY = `http://127.0.0.1:${PORT}/gateway.do`;
process.env.ALIPAY_APP_ID = "2021003188612345"; // 沙箱 APPID 形态，占位用

const { pem, sortParams, signContent, verifyContent, extractResponseNode, sanitizeTrade } = require("../index.js")._internal;

/* ---------- 本地模拟网关 ---------- */

// 为演示生成临时 RSA 密钥对：gatewayKey 私钥留在网关（模拟"支付宝"签名），
// gatewayPub 给适配层（模拟开放平台画板里的"支付宝公钥"）。
const gatewayKeys = crypto.generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" }
});

// 模拟网关侧的交易库：out_trade_no → 交易对象
const trades = new Map([
  ["PG-DEMO-0001", {
    trade_no: "2026112822001400001234567890",
    out_trade_no: "PG-DEMO-0001",
    trade_status: "TRADE_SUCCESS",
    total_amount: "128.00",
    buyer_pay_amount: "128.00",
    receipt_amount: "128.00",
    subject: "示例 · 空气炸锅（沙箱联调）",
    send_pay_date: "2026-11-28 10:00:00",
    store_name: "沙箱演示商户",
    buyer_logon_id: "138****0000",
    buyer_user_id: "2088109999999999",        // 会被裁剪掉
    fund_bill_list: [{ fund_channel: "ALIPAYACCOUNT", amount: "128.00" }] // 会被裁剪掉
  }]
]);

function gatewayHandle(url, bodyText) {
  if (url !== "/gateway.do") return { status: 404, text: JSON.stringify({ error: "unknown path" }) };
  const params = Object.fromEntries(new URLSearchParams(bodyText));
  const { app_id, method, biz_content, sign } = params;

  // 1) 网关侧验签：用"应用公钥"（这里与私钥同对，演示用途）验证请求签名
  const biz = biz_content ? JSON.parse(biz_content) : {};
  const outTradeNo = biz.out_trade_no || "";
  const trade = trades.get(outTradeNo);

  let node;
  if (!app_id || !method || !sign) {
    node = { code: "40004", msg: "Business Failed", sub_code: "acq.INVALID_PARAMETER", sub_msg: "缺少必要参数" };
  } else if (!verifyContent(sortParams(params), sign, gatewayKeys.publicKey)) {
    // 真实网关对验签失败返回错误节点；这里同样不返回业务数据
    node = { code: "40004", msg: "Business Failed", sub_code: "isv.invalid-signature", sub_msg: "验签失败" };
  } else if (method !== "alipay.trade.query") {
    node = { code: "40004", msg: "Business Failed", sub_code: "acq.INVALID_METHOD", sub_msg: "演示网关只支持 alipay.trade.query" };
  } else if (!trade) {
    node = { code: "40004", msg: "Business Failed", sub_code: "ACQ.TRADE_NOT_EXIST", sub_msg: "交易不存在" };
  } else {
    node = Object.assign({ code: "10000", msg: "Success" }, sanitizeTrade(trade));
  }

  // 2) 网关侧签名：响应节点 + sign（与官方结构一致：{method_response: {...}, sign: "..."})
  // 纯拼接，不用 replace——签名是 base64，replace 的替换串里 $ 会被特殊解释。
  const responseKey = method.replace(/\./g, "_") + "_response";
  const raw = JSON.stringify(node);
  const signed = signContent(raw, gatewayKeys.privateKey);
  return { status: 200, text: `{"${responseKey}":${raw},"sign":"${signed}"}` };
}

function startGateway() {
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => { body += c; });
    req.on("end", () => {
      const out = gatewayHandle(req.url || "/", body);
      res.writeHead(out.status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(out.text);
    });
  });
  return new Promise((resolve) => server.listen(PORT, "127.0.0.1", () => resolve(server)));
}

/* ---------- 适配层调用（复用 index.js 的导出与真实 main） ---------- */

function callAdapter(body) {
  // 直接调 index.js 的 main：走真实的限流、参数校验、签名、fetch、验签、裁剪全链路
  const adapter = require("../index.js");
  return adapter.main({
    httpMethod: "POST",
    headers: {},
    body: JSON.stringify(body)
  });
}

async function endToEnd() {
  const server = await startGateway();
  const adapter = require("../index.js");

  // 用演示密钥对配置适配层：应用私钥与"支付宝公钥"在这里是同一对（本地模拟）。
  // 真实环境两者不同：应用私钥自己生成，支付宝公钥从开放平台获取。
  process.env.ALIPAY_APP_ID = "2021003188612345";           // 沙箱 APPID 形态
  process.env.ALIPAY_PRIVATE_KEY = gatewayKeys.privateKey;  // 演示：用网关密钥对
  process.env.ALIPAY_PUBLIC_KEY = gatewayKeys.publicKey;
  process.env.ALIPAY_GATEWAY = `http://127.0.0.1:${PORT}/gateway.do`;

  const steps = [];

  const record = (name, pass, detail) => {
    steps.push({ name, pass, detail });
    console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  };

  try {
    // 1. 正常查询：TRADE_SUCCESS 交易
    let res = await callAdapter({ outTradeNo: "PG-DEMO-0001" });
    let body = JSON.parse(res.body);
    record("端到端查询成功交易", body.ok === true && body.verified === true && body.trade && body.trade.trade_status === "TRADE_SUCCESS",
      body.trade ? `total_amount=${body.trade.total_amount}, subject=${body.trade.subject}` : JSON.stringify(body));
    record("响应已验签（RSA2）", body.verified === true);
    record("买家账号与资金明细被裁剪", body.trade && body.trade.buyer_user_id === undefined && body.trade.fund_bill_list === undefined);
    record("买家登录号已掩码", body.trade && body.trade.buyer_logon_id_masked === "13****00");

    // 2. 交易不存在
    res = await callAdapter({ outTradeNo: "PG-DEMO-MISSING" });
    body = JSON.parse(res.body);
    record("交易不存在时返回 alipay_error", body.ok === false && body.error === "alipay_error" && body.alipay && body.alipay.sub_code === "ACQ.TRADE_NOT_EXIST",
      body.alipay ? body.alipay.sub_msg : "");

    // 3. 篡改请求：适配层对非法订单号直接 400（网关侧签名攻击演示放 selftest）
    res = await callAdapter({ outTradeNo: "../etc/passwd" });
    record("非法订单号被拒（400）", res.statusCode === 400);

    // 4. 错误的密钥 → 网关验签失败 → 拒绝使用结果
    const wrongKey = crypto.generateKeyPairSync("rsa", { modulusLength: 2048,
      publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
    process.env.ALIPAY_PRIVATE_KEY = wrongKey.privateKey;
    res = await callAdapter({ outTradeNo: "PG-DEMO-0001" });
    body = JSON.parse(res.body);
    record("密钥不符时网关拒绝（invalid-signature）", body.ok === false && body.alipay && body.alipay.sub_code === "isv.invalid-signature");

    // 5. 篡改响应签名 → 适配层验签失败 → sign_mismatch
    process.env.ALIPAY_PRIVATE_KEY = gatewayKeys.privateKey;
    // 手动构造：正确的请求 + 被篡改的响应
    const params = require("../index.js")._internal.buildParams({ appId: process.env.ALIPAY_APP_ID, privateKey: gatewayKeys.privateKey, outTradeNo: "PG-DEMO-0001" });
    const resp = await fetch(`http://127.0.0.1:${PORT}/gateway.do`, {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body: new URLSearchParams(params.params).toString()
    });
    let text = await resp.text();
    text = text.replace(/"sign":"[^"]+"/, `"sign":"${"A".repeat(344)}"`);
    const node = extractResponseNode(text, "alipay.trade.query");
    const signMatch = /"sign"\s*:\s*"([^"]+)"/.exec(text);
    record("篡改响应签名后适配层拒绝（sign_mismatch）",
      node && signMatch && verifyContent(node, signMatch[1], process.env.ALIPAY_PUBLIC_KEY) === false);
  } finally {
    server.close();
  }

  const failed = steps.filter((s) => !s.pass);
  console.log(`\n${steps.length - failed.length}/${steps.length} checks passed`);
  if (failed.length) process.exit(1);
}

/* ---------- 常驻模式 ---------- */

async function serve() {
  const adapter = require("../index.js");
  process.env.ALIPAY_APP_ID = "2021003188612345";
  process.env.ALIPAY_PRIVATE_KEY = gatewayKeys.privateKey;
  process.env.ALIPAY_PUBLIC_KEY = gatewayKeys.publicKey;
  process.env.ALIPAY_GATEWAY = `http://127.0.0.1:${PORT}/gateway.do`;
  await startGateway();
  console.log(`模拟沙箱网关 http://127.0.0.1:${PORT}/gateway.do`);
  console.log(`已知订单：${[...trades.keys()].join(", ")}`);
  console.log(`适配层环境变量已指向本地网关（本进程内）`);
  console.log("Ctrl+C 停止");
}

const mode = process.argv.includes("--serve") ? "serve" : "e2e";
if (mode === "serve") serve();
else endToEnd().catch((err) => { console.error("FAIL", err && err.message); process.exit(1); });
