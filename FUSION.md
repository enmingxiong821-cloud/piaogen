> **2026-12-03 合并完成**：`v0/` 根目录即最终参赛版，代码以根目录为准；`_design/ecosystem-r3/` 保留为开发与测试副本（其 `verify_*.py` 指向 8768）。

# R3 与主线融合方案（2026-12-03）

## 0. 为什么之前是隔离目录

一句话：隔离是你早先定的约束（只改 `v0/_design/ecosystem-r3`、不改生产、不提交、不部署），不是另起炉灶换产品。

两条技术原因：

| 原因 | 事实 |
|---|---|
| 结构不同 | 生产 V16.29 是单体：`app.js` 9043 行 + `styles.css` 2490 行。R3 是 ES module 拆分：18 屏 + 五栏 + 状态契约（`factsRevision` / `evidenceMeta` / 工具输入失效）。 |
| 风险叠加 | 在 9000 行单体内做同等改造，等于同时承担重写风险和线上回归风险；隔离目录能先证功能，再一次性替换。 |

决定变更：**R3 作为新版基线，生产作为能力来源**。下面是把生产能力搬进 R3 的映射，不是把 R3 塞回旧单体。

## 1. 映射表：生产 V16.29 → R3

| 生产能力 | R3 位置 | 状态 |
|---|---|---|
| 五栏导航（今天/案卷/资产/助手/我的） | `#main-nav` | 在位 |
| 18 个 screen | `data.js: screens` | 在位 |
| 消费链路 拍票→雷达→3+1→陪办→回执 | `import→parsing→triage→result→case→action→done` | 在位 |
| 资金售后六类 | `finance.js: FINANCE_TYPES` | 在位 |
| 11 项办事台 | `data.js: tools` + `tools.js` | 在位 |
| 证据来源/状态/用途 + 移出撤销 | `evidenceMeta` + `case-workbench.js` | 在位 |
| 金额三口径 | `.money` 三段 | 在位 |
| 家庭报告（月份/成员筛选） | `annual` | 在位 |
| 权利库检索 | `rights` + `rightsContent()` | 在位 |
| 本地规则整理 + 可配置模型调用 | `api-client.js` + 预览发送 | 在位 |
| 承诺兑现三态 / 工单锁价 / 退款逐笔归属 | `case()` 三个区块 | 在位（R3 新增） |
| 订阅台账 / 签约前 5 句 / 口述提取 / 朗读 | assets、rights、import、case | 在位（R3 新增） |
| 支付宝入口参数(from/biz/order/amount/date) | `alipay-bridge.js` | **本轮补** |
| 支付宝接入面说明页 | `settings → alipay` | 在位（仅说明，未接入） |
| MCP 七工具说明页 | `settings → agent-api` | 在位；**无 manifest/端点** |
| OCR / 识图兜底 | — | **缺**（R3 明确标"不运行 OCR"） |
| 3+1 合议 | — | **缺** |
| 「找谁」36 类 | 仅 `channel` 工具 + 4 条权利 | **缺** |
| 价保计算 / 囤货用量 | 仅 `compare` 展示 | **缺** |
| 备份导入导出 | — | **缺** |
| PWA / service worker | — | **缺** |

## 2. 补齐顺序（按评分维度，不按页数）

| 优先 | 缺口 | 影响维度 | 依据 |
|---:|---|---|---|
| 1 | 支付宝入口参数 + 来源条 | 生态适配 | 生产已有 `alipay-bridge.js` 与 15 项冒烟；本轮已搬 |
| 2 | MCP manifest + 只读端点说明 | 生态适配 / 执行能力 | ✅ 本轮：`agent-manifest.json` + 七工具契约页 |
| 3 | 真实模型同题对照（R3 vs 生产） | AI 必要性 | ⏳ 需要你的端点与 Key；代码路径已就绪 |
| 4 | 「找谁」36 类并入 rights/channel | 用户价值 | ✅ 本轮：`channel-data.js` 36 类 + 关键词检索 |
| 5 | 价保 / 囤货 / 备份导出 | 产品体验 | ✅ 本轮：囤货用量、示例 JSON 导出、重置 |
| 6 | 5 位真人测试 | 用户价值 | ⏳ 必须真人，不能合成 |

## 3. 晋级为正式主入口的门槛

1. R3 全部 `verify_*.py` 通过，且 `verify_inventory.py` ≥ 51 项。
2. 生产 27 套 smoke 逐条映射到 R3 契约，或写明"该套件在 R3 不适用"的理由。
3. 390 / 768 / 1440 三宽截图对照，无横向溢出。
4. 你本人确认正文、截图、链接后才改 `v0/index.html` 指向 R3。**在此之前生产文件不动。**

## 4. 本轮已落地

| 文件 | 改动 |
|---|---|
| `alipay-bridge.js` | 新增：解析入口参数、按 biz 分流、只采用合法金额日期、`verified` 恒为 false |
| `app.js` | 启动时读入口参数 → 建示例案卷 → 跳对应屏 → toast 声明"不是验真" |
| `pages.js` | `renderPage` 在 case/financeCase 前置 `.entry-strip` 来源条 |
| `demo-state.js` | `demo.entry` 字段 |
| `layout-polish.css` | `.entry-strip` 样式（≤480px 收敛） |
| `verify_fusion.py` | 新增断言 |
| `channel-data.js` | 新增：36 类「找谁」公开路径（从生产 `toolbox-data.js` 迁移） |
| `tools.js` | channel 支持 36 类关键词检索与按 id 精确查；benefit 增加囤货剩余与周均摊 |
| `agent-manifest.json` | 新增：七工具契约声明，端点显式未上线 |
| `pages.js` | MCP 页渲染七工具表 + 下载链接；设置页增加导出/重置 |
| `manifest.webmanifest` / `sw.js` / `icon.svg` | 新增：PWA 外壳，网络优先回缓存 |
| `verify_channels.py` 19/19 · `verify_pwa_backup.py` 20/20 | 新增断言 |

## 5. 边界（不变）

- 入口参数只是线索，不是交易成立证明，不做验真。
- 不代登录、不代提交、不收款、不托管资金。
- 金额三口径不合并；只有本人确认到账才计入已解决。
- 不承诺"保证退回"，不倒计无公开依据的天数。
