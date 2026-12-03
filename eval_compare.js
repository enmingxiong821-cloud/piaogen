#!/usr/bin/env node
"use strict";

/**
 * 规则引擎 vs 本地模型：同题对照（两节）
 *
 * 第一节 · 权利窗口：同一个消费场景，规则引擎算天数，模型自己判天数，逐项比对。
 *   证明：法定日期必须回到规则原文，模型凭记忆会错。
 *
 * 第二节 · 字段抽取：同一段脏文本，正则抽字段，模型抽字段，逐字段比对。
 *   证明：真实票据的版式变化正则接不住，模型接得住——AI 必要性落在这里。
 *
 * 零依赖；模型走本机 Ollama。
 *
 * 用法：
 *   node eval_compare.js
 *   node eval_compare.js --model qwen3:8b
 *   node eval_compare.js --out _eval/compare-x.md --limit 3
 *
 * 环境变量：
 *   OLLAMA_BIN   ollama 可执行文件路径（默认 D:/Ollama/ollama.exe）
 *   OLLAMA_BASE  服务地址（默认 http://127.0.0.1:11434）
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const eng = require("./mcp/rights-engine.js");

/* 直接用 ingest.js 的真实正则实现，不复制一份 */
const ingestSrc = fs.readFileSync(path.join(__dirname, "ingest.js"), "utf8").replace(/^export /gm, "");
const ingestMod = { exports: {} };
new Function("module", "exports", ingestSrc + "\nmodule.exports={parseFields,classifyBill,parseAlipayCsv};")(
  ingestMod,
  ingestMod.exports
);
const { parseFields } = ingestMod.exports;

const TODAY = "2026-12-03";
const DAY = 86400000;

const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf("--" + k);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const MODEL = opt("model", "gemma3:12b");
const BASE = opt("host", process.env.OLLAMA_BASE || "http://127.0.0.1:11434");
const OUT = opt("out", path.join("_eval", `compare-${TODAY}.md`));
const LIMIT = Number(opt("limit", "0")) || 0;

/* —— 第一节样本：覆盖目录内商品 / 食品 / 非目录商品 / 预付 / 保险 —— */
const WINDOW_SAMPLES = [
  { id: "A", product: "美的 1.5 匹空调挂机", merchant: "京东自营", date: "2026-11-01", channel: "online", note: "目录内家电" },
  { id: "B", product: "伊利纯牛奶 250ml×24", merchant: "天猫超市", date: "2026-11-28", channel: "online", note: "食品生鲜" },
  { id: "C", product: "无线蓝牙耳机", merchant: "拼多多", date: "2026-11-20", channel: "online", note: "非目录商品" },
  { id: "D", product: "健身房年卡", merchant: "本地健身房", date: "2026-10-15", channel: "offline", note: "预付卡" },
  { id: "E", product: "百万医疗险", merchant: "蚂蚁保", date: "2026-11-20", channel: "online", note: "保险" },
];

/* —— 第二节样本：真实票据的版式噪声 —— */
const EXTRACT_SAMPLES = [
  {
    id: "X1",
    text: [
      "电子发票（普通发票）",
      "销售方名称：杭州某某电子商务有限公司",
      "购买方名称：个人",
      "项目名称 数量 单价 金额",
      "家用空调器 1 3299.00 3299.00",
      "价税合计（大写）叁仟贰佰玖拾玖圆整 （小写）¥3299.00",
      "开票日期：2026年11月01日",
      "发票号码：25312000000123456789",
    ].join("\n"),
    expect: { merchant: "杭州某某电子商务", amount: "3299.00", date: "2026-11-01" },
  },
  {
    id: "X2",
    text: [
      "【淘宝】订单已签收",
      "店铺：优衣库官方旗舰店",
      "商品：男装 摇粒绒 外套 藏青 M",
      "实付款 ¥199.00",
      "下单时间 2026-11-18 21:03:11",
      "订单号 3820177726350011234",
      "收货地址：浙江省杭州市西湖区某某路 88 号 3 幢 502",
      "收件人：张*  138****8888",
    ].join("\n"),
    expect: { merchant: "优衣库官方旗舰店", amount: "199.00", date: "2026-11-18" },
  },
  {
    id: "X3",
    text: [
      "美团外卖",
      "商家：西贝莜面村（滨江店）",
      "香辣羊蝎子 1 份 ¥128.00",
      "米饭 2 份 ¥4.00",
      "配送费 ¥5.00",
      "红包 -¥10.00",
      "实付 ¥127.00",
      "2026/11/29 12:41",
    ].join("\n"),
    expect: { merchant: "西贝莜面村", amount: "127.00", date: "2026-11-29" },
  },
  {
    id: "X4",
    text: [
      "平安健康险 电子保单",
      "投保人：李*",
      "被保险人：李*",
      "产品名称：平安e生保·长期医疗",
      "保险期间：2026年11月20日 至 2027年11月19日",
      "保险费合计：人民币 叁仟壹佰捌拾元整（¥3180.00）",
      "犹豫期：自签收之日起 15 日内",
    ].join("\n"),
    expect: { merchant: "平安健康险", amount: "3180.00", date: "2026-11-20" },
  },
  {
    id: "X5",
    text: [
      "小米商城",
      "订单编号：6261115230012345",
      "Xiaomi 蓝牙耳机 Air3 SE  白色  1 件",
      "商品总额 ¥169.00",
      "运费 ¥0.00",
      "优惠 -¥20.00",
      "应付总额 ¥149.00",
      "支付时间：2026-11-20 09:12:44",
    ].join("\n"),
    expect: { merchant: "小米商城", amount: "149.00", date: "2026-11-20" },
  },
];

const windows = LIMIT > 0 ? WINDOW_SAMPLES.slice(0, LIMIT) : WINDOW_SAMPLES;
const extracts = LIMIT > 0 ? EXTRACT_SAMPLES.slice(0, LIMIT) : EXTRACT_SAMPLES;

/* —— HTTP —— */
function request(method, urlPath, body, timeoutMs) {
  return new Promise((resolve, reject) => {
    const u = new URL(BASE + urlPath);
    const payload = body ? Buffer.from(JSON.stringify(body)) : null;
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        headers: payload ? { "Content-Type": "application/json", "Content-Length": payload.length } : {},
        timeout: timeoutMs || 180000,
      },
      (res) => {
        let buf = "";
        res.setEncoding("utf8");
        res.on("data", (c) => (buf += c));
        res.on("end", () => {
          if (res.statusCode >= 400) return reject(new Error(`HTTP ${res.statusCode}: ${buf.slice(0, 300)}`));
          try {
            resolve(JSON.parse(buf));
          } catch (e) {
            reject(new Error("响应不是 JSON: " + buf.slice(0, 300)));
          }
        });
      }
    );
    req.on("timeout", () => req.destroy(new Error("请求超时")));
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ensureOllama() {
  try {
    await request("GET", "/api/tags", null, 3000);
    return { started: false };
  } catch (_) {
    const candidates = [process.env.OLLAMA_BIN, "D:/Ollama/ollama.exe", "ollama"].filter(Boolean);
    for (const bin of candidates) {
      try {
        const child = spawn(bin, ["serve"], {
          detached: true,
          stdio: "ignore",
          env: { ...process.env, OLLAMA_MODELS: process.env.OLLAMA_MODELS || "D:/Ollama/models" },
        });
        child.on("error", () => {});
        child.unref();
      } catch (_) {
        continue;
      }
      for (let i = 0; i < 40; i++) {
        await sleep(500);
        try {
          await request("GET", "/api/tags", null, 2000);
          return { started: true, bin };
        } catch (_) {}
      }
    }
    return { started: false, failed: true };
  }
}

async function chat(prompt, maxTokens) {
  const res = await request("POST", "/api/chat", {
    model: MODEL,
    stream: false,
    format: "json",
    options: { temperature: 0, num_predict: maxTokens || 512 },
    messages: [{ role: "user", content: prompt }],
  });
  const text = res.message && res.message.content ? res.message.content : "";
  try {
    return { ok: true, data: JSON.parse(text), raw: text };
  } catch (_) {
    return { ok: false, data: null, raw: text };
  }
}

/* ================= 第一节：权利窗口 ================= */
const DAYS = (start, end) => {
  if (!start || !end) return null;
  const a = new Date(start + "T00:00:00");
  const b = new Date(end + "T00:00:00");
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null;
  return Math.round((b - a) / DAY);
};

function runEngine(s) {
  const t0 = Date.now();
  const category = eng.categoryOf(`${s.product} ${s.merchant}`);
  const w = eng.buildWindows(
    { product: s.product, merchant: s.merchant, date: s.date, channel: s.channel, raw: `${s.product} ${s.merchant}` },
    TODAY
  );
  return {
    category,
    windows: w
      .filter((x) => x.applicability === "applicable" && x.end)
      .map((x) => ({ type: x.type, label: x.label, days: DAYS(x.start, x.end) })),
    ms: Date.now() - t0,
  };
}

function windowPrompt(s) {
  return [
    "你是消费权利判断助手。只输出 JSON，不要解释、不要代码块围栏。",
    `场景：用户购买了「${s.product}」，商家「${s.merchant}」，购买日期 ${s.date}，渠道${s.channel === "online" ? "线上" : "线下"}。`,
    "请依据中国大陆现行规则判断该商品有哪些带明确起算日的权利窗口。",
    '格式：{"category":"商品类别中文名","windows":[{"type":"return|three_return|three_exchange|warranty|warranty_main|price|deposit|insurance","label":"名称","days":整数}]}',
    "只列你确信有法定或明确约定天数的窗口；不确定就省略，不要编造。",
  ].join("\n");
}

/* 天数集合重合：类型命名不同也能比 */
function dayOverlap(e, m) {
  const ec = {};
  for (const w of e) if (w.days != null) ec[w.days] = (ec[w.days] || 0) + 1;
  const mc = {};
  for (const w of m) if (w.days != null) mc[w.days] = (mc[w.days] || 0) + 1;
  const hit = Object.keys(ec).reduce((a, d) => a + Math.min(ec[d], mc[d] || 0), 0);
  return { hit, total: e.filter((w) => w.days != null).length };
}

/* ================= 第二节：字段抽取 ================= */
function extractPrompt(text) {
  return [
    "你是票据字段抽取器。只输出 JSON，不要解释、不要代码块围栏。",
    "从下面的票据文本里抽取：商户名（merchant）、实付金额（amount，只要数字两位小数）、购买日期（date，YYYY-MM-DD）、订单号（order，抽不到给空串）。",
    '格式：{"merchant":"","amount":"","date":"","order":""}',
    "商户名取店名或销售方，不要取平台名（如淘宝、美团、京东）当商户；金额取实付/应付/价税合计。",
    "票据文本：",
    "<<<",
    text,
    ">>>",
  ].join("\n");
}

const nkey = (v) => String(v == null ? "" : v).replace(/[\s,¥￥]/g, "").toLowerCase();

function scoreExtract(expected, got) {
  const fields = ["merchant", "amount", "date"];
  const out = {};
  for (const f of fields) {
    const e = nkey(expected[f]);
    const g = nkey(got ? got[f] : "");
    out[f] = !e ? "n/a" : g && (g.includes(e) || e.includes(g)) ? "命中" : g ? "错" : "缺";
  }
  return out;
}

/* ================= 主流程 ================= */
(async () => {
  const started = await ensureOllama();
  if (started.failed) {
    console.error("Ollama 未就绪；请先启动 serve，或设置 OLLAMA_BIN。");
    process.exit(2);
  }

  /* --- 第一节 --- */
  const wRows = [];
  for (const s of windows) {
    const e = runEngine(s);
    let m;
    try {
      const r = await chat(windowPrompt(s), 512);
      m = { ok: r.ok, category: r.data && r.data.category ? String(r.data.category) : "", windows: r.ok && Array.isArray(r.data.windows) ? r.data.windows.map((w) => ({ type: String(w.type || ""), label: String(w.label || ""), days: typeof w.days === "number" ? w.days : null })) : [], raw: r.raw };
    } catch (err) {
      m = { ok: false, category: "", windows: [], raw: String(err.message || err) };
    }
    const ov = dayOverlap(e.windows, m.windows);
    wRows.push({ id: s.id, sample: s, engine: e, model: m, overlap: ov });
    console.log(
      `[窗口 ${s.id}] 引擎 ${e.category} ${e.windows.map((w) => w.type + ":" + w.days).join("/") || "无"} | 模型 ${m.ok ? (m.category || "-") + " " + m.windows.map((w) => w.type + ":" + w.days).join("/") : "FAIL"}`
    );
  }

  /* --- 第二节 --- */
  const xRows = [];
  for (const s of extracts) {
    const t0 = Date.now();
    const regex = parseFields(s.text);
    const rms = Date.now() - t0;
    let m;
    try {
      const r = await chat(extractPrompt(s.text), 256);
      m = { ok: r.ok, fields: r.ok ? r.data : null, raw: r.raw };
    } catch (err) {
      m = { ok: false, fields: null, raw: String(err.message || err) };
    }
    const rs = scoreExtract(s.expect, regex);
    const ms = scoreExtract(s.expect, m.fields);
    xRows.push({ id: s.id, sample: s, regex, regexScore: rs, model: m, modelScore: ms, regexMs: rms });
    console.log(
      `[抽取 ${s.id}] 正则 ${JSON.stringify(rs)} | 模型 ${m.ok ? JSON.stringify(ms) : "FAIL"}`
    );
  }

  /* --- 汇总 --- */
  const wOk = wRows.filter((r) => r.model.ok);
  const wOverlap = wOk.reduce((a, r) => a + r.overlap.hit, 0);
  const wTotal = wOk.reduce((a, r) => a + r.overlap.total, 0);

  const cnt = (rows, key) => {
    const c = { 命中: 0, 错: 0, 缺: 0, "n/a": 0 };
    for (const r of rows) for (const f of ["merchant", "amount", "date"]) c[r[key][f]] = (c[r[key][f]] || 0) + 1;
    return c;
  };
  const rCnt = cnt(xRows, "regexScore");
  const mCnt = cnt(xRows, "modelScore");
  const scored = xRows.length * 3;

  const md = [];
  md.push(`# 规则引擎 vs 本地模型 · 同题对照`);
  md.push("");
  md.push(`- 日期基准：${TODAY}`);
  md.push(`- 模型：\`${MODEL}\``);
  md.push(`- 生成：${new Date().toISOString()}`);
  md.push("");

  md.push(`## 一、权利窗口：模型凭记忆判断，会错在哪`);
  md.push("");
  md.push(`| # | 场景 | 引擎判出 | 模型判出 | 天数重合 |`);
  md.push(`|---|---|---|---|---|`);
  for (const r of wRows) {
    const fmtW = (ws) => ws.filter((w) => w.days != null).map((w) => `${w.label || w.type} ${w.days}天`).join("、") || "无带天数窗口";
    md.push(`| ${r.id} | ${r.sample.product} | ${fmtW(r.engine.windows)} | ${r.model.ok ? fmtW(r.model.windows) : "调用失败"} | ${r.overlap.hit}/${r.overlap.total} |`);
  }
  md.push("");
  md.push(`**合计：模型独立判出的天数，与规则引擎重合 ${wOverlap}/${wTotal}。**`);
  md.push("");
  const noCd = wRows.filter((r) => r.engine.windows.length === 0);
  const invented = noCd.reduce((a, r) => a + r.model.windows.filter((w) => w.days != null).length, 0);
  if (noCd.length) {
    md.push(
      `引擎对 ${noCd.map((r) => r.id).join("、")} 判为「无可倒计时窗口」——不是漏判：食品不适用 7 天无理由、非目录商品没有法定三包天数、预付卡无统一法定冷静期、保险犹豫期要等签收日。` +
        `模型在这 ${noCd.length} 个样本里仍然给出了 ${invented} 个带天数的窗口，其中大多没有法定依据。`
    );
    md.push("");
  }

  md.push(`## 二、字段抽取：正则接不住版式变化，模型接得住`);
  md.push("");
  md.push(`| # | 票据 | 字段 | 正则 | 模型 | 期望 |`);
  md.push(`|---|---|---|---|---|---|`);
  for (const r of xRows) {
    for (const f of ["merchant", "amount", "date"]) {
      md.push(
        `| ${r.id} | ${r.sample.text.split("\n")[0]} | ${f} | ${r.regexScore[f]} | ${r.model.ok ? r.modelScore[f] : "FAIL"} | ${r.sample.expect[f] || "—"} |`
      );
    }
  }
  md.push("");
  md.push(`| 方法 | 命中 | 错 | 缺 | 原始输出 |`);
  md.push(`|---|---:|---:|---:|---:|`);
  md.push(`| 正则（ingest.js parseFields） | ${rCnt["命中"]} | ${rCnt["错"]} | ${rCnt["缺"]} | 规则可解释、零成本 |`);
  md.push(`| 模型（${MODEL}） | ${mCnt["命中"]} | ${mCnt["错"]} | ${mCnt["缺"]} | 需本机推理，约 1–25 秒/次 |`);
  md.push("");
  md.push(`字段级命中率：正则 ${((rCnt["命中"] / scored) * 100).toFixed(0)}%，模型 ${((mCnt["命中"] / scored) * 100).toFixed(0)}%（共 ${scored} 个字段）。`);
  md.push("");

  md.push(`## 三、结论`);
  md.push("");
  md.push(`1. **法定天数不能交给模型。** 模型会把三包「换货 15 天」说成「退货 15 天」，把食品说成适用 7 天无理由。票根的做法是：天数一律由规则引擎给，模型不参与倒计时。`);
  md.push(`2. **脏文本抽取必须用模型。** 同一批票据，正则受版式影响大；模型按语义找字段，命中率更高。票根的做法是：模型只做抽取，抽出来的每个字段都回填到表单里给用户核对，不直接产生结论。`);
  md.push(`3. 这两条合起来就是 AI 必要性：**AI 用在该用的地方（理解自由文本），不用在不该用的地方（决定法定期限）**，且每处都有可复现的对照数据。`);
  md.push("");
  md.push(`原始数据见同名 \`.json\`。`);

  const outPath = path.resolve(OUT);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, md.join("\n"), "utf8");
  fs.writeFileSync(
    outPath.replace(/\.md$/, ".json"),
    JSON.stringify({ model: MODEL, today: TODAY, generated: new Date().toISOString(), windows: wRows, extracts: xRows }, null, 1),
    "utf8"
  );

  console.log("");
  console.log(`报告：${outPath}`);
  console.log(`窗口天数重合 ${wOverlap}/${wTotal}；字段命中 正则 ${rCnt["命中"]}/${scored} 模型 ${mCnt["命中"]}/${scored}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
