# 票根 · 最终参赛版（2026-12-03）

> 付款之后，权利开始计时。`v0/` 根目录即运行入口，只有这一套前端。

## 1. 一句话

先算「家里悄悄亏了多少」，再把还能拿回的钱、还能退的货、还能关的续费，办成一宗有证据、有路径、有回执的案卷。

不是记账，不是投诉信生成器，不是聊天助手，是**付款后的权利回执层**。

## 2. 运行

```powershell
cd "C:\Users\Caspian6610\Desktop\竞赛\支付宝智能体涌现\v0"
python serve.py
```

打开 `http://127.0.0.1:8765/`。纯静态、无构建、无外网依赖；OCR、PDF、ZIP 组件随包本地加载。

打包：

```powershell
python build_final.py
```

产物 `v0/dist_app/piaogen-r3-final.zip`：65 文件，ZIP 约 10.2 MB。SHA-256 以 `build_final.py` 输出为准，并写入包内 `release-manifest.json` 的逐文件哈希与 `../夺冠设计_2026-11-21/137_全面融合落地_2026-12-03.md`。

## 3. 结构

| 层 | 文件 |
|---|---|
| 入口 | `index.html` → `app.js`（ES module） |
| 页面 | `pages.js`（18 屏）、`data.js`（屏幕/工具/源码表） |
| 任务 | `tools.js`（11 工具）、`channel-data.js`（36 类找谁） |
| 导入 | `ingest.js`（OCR / PDF / 账单 CSV / 备份 ZIP / 保单解析） |
| 资金 | `finance.js`（六类）、`case-workbench.js`（案卷工作台） |
| 状态 | `demo-state.js`（会话示例 + 事实版本）、`case-checks.js` |
| 助手 | `viewer.js`（WebGL 三维）、`behavior.js`、`interaction-system.js`、`companion-window.js`、`avatar-editor.js` |
| 接入 | `alipay-bridge.js`（入口参数）、`agent-manifest.json`（七工具契约）、`mcp/`（本地 MCP 服务端）、`api-client.js`（兼容模型） |
| 本地组件 | `vendor/`（Tesseract chi_sim、pdf.js、JSZip，全部离线） |
| 外壳 | `manifest.webmanifest`、`sw.js`、`icon.svg` |
| 样式 | `styles.css`、`pages.css`、`fusion.css`、`layout-polish.css`、`companion-*.css`、`case-workbench.css` |

## 4. 已落地能力（18 屏 / 5 栏）

| 组 | 内容 |
|---|---|
| 今天 | 今日一件事结果先行、收件箱六类提醒、家庭体检入口、承诺到期复查、等待到账后 3 天回访提醒（不倒计时） |
| 凭证 | 口述提取、本机文件导入（截图 OCR / PDF / 支付宝账单 CSV / 备份 ZIP / 保单合同）、三字段核对 |
| 分拣 | 支付宝账单七类识别（花呗分期、花呗未还、自动续费、生活缴费、保险缴费、退款入账、收入）、消费票与资金案卷分流 |
| 消费 | 案卷、证据来源/状态/用途/取证时间/内容指纹、同名证据不重复入档、移出撤销、证据图放大、三金额口径、时间线、朗读、涂抹后入档、证据缺口、反事实三条 |
| 资金 | 六类资金案卷、退款逐笔归属、工单锁价、订阅台账留退降档、未来 90 天扣费时间轴（本地日期，东八区不前移） |
| 办事 | 11 工具、36 类官方路径、规则库（18 类三包/16 路径/6 组价保）、诉求四版语气、分受众遮罩建议、材料包打印（带页脚）、回执卡下载 |
| 家庭 | 月度报告、成员筛选、三种口径不合并 |
| 接口 | 支付宝入口参数分流、五接入面说明、MCP 七工具契约页与本地服务端、兼容模型单次授权发送、连接测试（先预览一条 JSON 再发） |
| 助手 | 本地意图面板：一句话拆成「理解 / 工具 / 下一步」，匹配金额与日期，可一键跳到对应工具；不调用模型 |
| 外壳 | PWA 离线、备份导入导出、长辈模式、真人测试模式（P1–P5） |

## 5. 验证

口径分三桶，逐套可复现（`python _design/ecosystem-r3/verify_*.py`），全部 0 失败：

| 桶 | 内容 | 项数 |
|---|---|---|
| 逻辑/交互回归 | verify.py 44 / pages 294 / inventory 58 / channels 21 / fusion 24 / fusion2 12 / refund 18 / upgrade 21 / extra 23 / extra2 19 / pwa_backup 22 / uv_dryrun 28 / intake 17 / audit 31 / interaction 35 / workbench 54 / companion 38 / free_companion 24 / full 16 / final6 25 / final7 24 / rules_audit 26 / eco_loop 85 | 976 |
| 3D 资产一致性 | verify_model.py（GLB/JSON 同源、闭合、法线、正体积、索引预算） | 910 |
| 发布包 | verify_release.py（独立解压 65 文件实跑，无 404、无外部请求、规则库随包可加载） | 18 |

合计 1,904 项（逻辑/交互 976 + 3D 910 + 发布包 18）。真实实跑：本机 OCR 输出「示例商户 / 428.00」置信 93；账单 CSV 4 行分类正确；保单解析出机构、¥3180、犹豫期 15 天并丢弃证件号；包内 MCP 服务端列出 7 工具；规则 vs 模型同题对照窗口重合 2/4、抽取正则 13/15 vs 模型 15/15；证据入档写入 SHA-256 前 8 位指纹与取证时间，同名再次添加被拒。

## 6. 没做的事（如实写）

- 两站已上线 R3（GitHub Pages 与 CloudBase 149 文件，各 18/18）；托管 MCP 0.6.0 在线（`/health` 200，写操作返回 `public_read_only`），`piaogen-r3-v8` 缓存。
- 真实模型证据（2026-12-04）：本机 `gemma3:12b` 经回环 OpenAI 兼容端点接入助手页，连接 487 ms、事实整理 8.8 s、保证性追问 4.5 s 且明确「不能保证」；录屏 30.5 s 与截图见 `视觉概念/投稿_R3/ai/`，说明见 `AI_EVIDENCE.md`。
- 未接入支付宝真实账户，未发布小程序，未上线托管 MCP。
- 已跑规则 vs 模型同题对照（`node eval_compare.js`）；未做 5 位真人测试。
- PDF 为扫描件且无文本层时，提示改用截图，不做内置 OCR 回退。
- 不代登录、不代提交、不收款、不托管资金；不承诺保证退回。
- 金额三口径不合并；只有本人确认到账才计入已解决。

## 7. 提交材料清单

| 项 | 位置 |
|---|---|
| 可运行包 | `dist_app/piaogen-r3-final.zip` |
| 本地预览 | `python serve.py` → 8765 |
| 评分与对比 | `../夺冠设计_2026-11-21/136_全赛道评分制与全面对比_2026-12-03.md` |
| 融合记录 | `../夺冠设计_2026-11-21/137_全面融合落地_2026-12-03.md` |
| 融合说明 | `FUSION.md` |
| 真人测试包 | `UV_PACK.md` |
