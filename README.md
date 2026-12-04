# R3隔离样板 · 三维女孩与自由拖动

> **2026-12-02角色复评已完成，接手入口：[RESUME_2026-12-01.md](RESUME_2026-12-01.md)。** 现行隔离候选为152节点白发猫耳原创角色；模型校验964/964（结构+浏览器），核心业务44/44，透明拖动24/24，助手38/38，工作台54/54，全站286/286，交互35/35。下文85节点及旧验证数字属于历史基线，不能当作新版验收。

现行角色已改为原创三维动漫女孩：透明人物入口、直接拖动、点击打开对话；助手页「自由放置」可释放人物。详见 [人物与拖动验收](CHARACTER_UPGRADE.md)。已通过浏览器查看 Sketchfab 与 CG美术之家公开预览及协议，找到小舞候选；购买/使用许可及原始模型文件未取得，未下载、未付费、未接入。下文 R4 票据伙伴为历史记录，模型现状以本页「模型边界」及新验收记录为准。

最新记录：[视频证据与实现对照](design-review/video-reference/IMPLEMENTATION-MAP.md)、[130条来源审计](design-review/video-reference/SOURCE-AUDIT.md)。本轮新增连续导航、底部设置抽屉、短拖回弹/长拖取消、资产分段跟手、长页紧凑标题及请求状态反馈；35/35交互验收，44/44助手、286/286全站、38/38角色工坊与浮窗回归通过。

实际查看3条视频的33个时间点画面；文档130条分享中的17条有具体设计文本证据。未完成全部视频精读，没有完整逐字转写。正文快照审计与媒体抽帧是不同证据集。

```powershell
python v0/_design/ecosystem-r3/verify_interaction.py
```

上条命令从项目根运行。动效实拍：[interaction-demo.gif](design-review/video-reference/implementation/interaction-demo.gif)；18张干净三端截图位于同目录的 `clean-*.png`。

## R4轻服务台与任务伙伴

最新落地：[R4实拍复评与任务行为](design-review/2026-12-01-r4/review-after.md)。角色已重建完整体积，动作由输入、核对、请求、缺材料和结果事件驱动，手动动作只留在折叠预览。`behavior.js`负责本地状态反馈，不自动联网或办理。手机输入与主按钮提前至首屏。

新增任务验收39/39；原助手44/44、全站286/286、形象与浮窗38/38、模型264/264。真实API和手机真机未验证。

2026-12-01。隔离可交互设计样板，非生产版本。18个主页面、11项专属工具、六类资金表单及10项公开说明已改版；业务数据为合成示例，刷新清空。记忆与API保持独立授权。

## 首次偏好与九项办事扩展

最新验收：[偏好与办事扩展验收](PREFERENCES_WORKBENCH.md)。首次可选择起始页、字号、安静模式、透明度与逐步回复，也可跳过；后续在「我的 → 使用偏好」修改。低频助手配置和本次回复选项默认折叠。记忆保存、API 外发仍需独立同意。

新增到期清单、扣费证据核对、商家回复复查、事实与渠道核对、家庭保单台账、家庭补货、防诈核验、签约前核对、报价版本回执；保留原11项工具。草稿与业务确认仅本次会话，刷新重置。新增回归54/54；同版既有助手44/44、交互35/35、角色与浮窗38/38、全站286/286通过。

从项目根运行：

```powershell
python v0/_design/ecosystem-r3/verify_workbench.py
```

## 本地运行

在v0目录启动独立服务，避免生产Service Worker干扰：

```powershell
python _design/ecosystem-r3/serve.py
```

打开 http://127.0.0.1:8768/ 。不能使用file://直接打开。

## 文件与职责

- `pages.js`：18屏任务结构、案卷搜索、成员/月份报告、权利检索和公开说明。
- `pages.css`：蓝白三层令牌、任务区、分拣/凭证/案卷/服务目录与响应式。
- `demo-state.js`：会话草稿、合成消费案卷、证据来源元数据、负责人/复核版本与幂等结果记录，不访问长期记忆。
- `tools.js`：11工具专属字段、校验和预览结果，非通用单输入弹窗。
- `finance.js`：六类具名字段与独立校验。类型切换保留各自输入及证据勾选。
- `app.js`：路由/返回、合成流程、角色与既有记忆/API协调。
- `memory.js`：独立IndexedDB，逐条同意、TTL、编辑/停用/遗忘；刷新列表保留表单节点。
- `api-client.js`：用户自选Chat Completions兼容端点；每次快照预览确认，Key仅页内存，SSE/JSON/停止/超时。
- `build_model.py` / `viewer.js`：原创程序化三维动漫女孩，真实网格GLB与同源scene.json；实体头发与五官、蓝白服装、肩髋分组动作、透明画布与无地面模型。

## 角色自定义与自由移动

助手页选择“自定义形象”：提供三款预设、名字、服装主色/点缀颜色、体型、眼睛、动作幅度与显示尺寸。也可导入本机 PNG/JPEG/WebP/GIF（≤5MiB，≤4096×4096）；图片仅本机解码，安静模式/减少动效使用静态帧。栅格图片不具备网格旋转和表情。不支持任意GLB/FBX/Live2D导入。

改动默认仅本次会话。勾选许可并点击“保存到本机”后，形象配置与图片存入独立IndexedDB `piaogen-r3-appearance`；可删除。配置JSON导出不含图片、Key、记忆或对话。`avatar-editor.js`处理校验、存储及渲染参数。

“悬浮工作区”复用同一份聊天/记忆/API节点，可拖动、靠左、靠右、铺满可用视口、收起或回助手页；切业务页保留聊天草稿。人物本身支持拖动、方向键、Shift加速与Home复位；没有白底座或独立拖动手柄。手动放置后跨页、滚动保持位置，可拖至当前网页可见区域四角；窗口缩小会把人物限制在屏内。对话窗仍避开底栏。移动范围限当前浏览器，不是操作系统桌面悬浮窗；位置仅会话内保存。实现为 `companion-window.js` / `.css`。

参考研究见 [OPEN_SOURCE_REFERENCES.md](OPEN_SOURCE_REFERENCES.md)。当前实现没有复制Operit/OpenMinis代码或素材。

新增特性验证：

```powershell
python _design/ecosystem-r3/verify_companion.py
```

报告和截图：`verification/companion-upgrade/`。最新落地记录：[COMPANION_UPGRADE.md](COMPANION_UPGRADE.md)。

## 模型边界

当前隔离候选模型152节点、61,052顶点、121,500三角面，GLB 2,329,200字节；结构+浏览器校验964/964通过。网页实时采集四视角无页面错误、无外部请求；Blender Cycles 32 samples 四视角透明渲染成功。模型为原创程序化角色，已完成脸形、白发分层、猫耳、连帽服与雾蓝下装的一轮视觉修正，但仍不是商业精雕资产，也不能宣称达到参考人物的真人级精细度或视觉定稿。实际指标见 `model/model-report.json`，页面加载 `scene.json`，GLB是同几何下载资产。尚无通用glTF加载器、骨骼蒙皮、真实发丝/布料物理或实时投影阴影。渲染失败时文字操作仍可继续。

## 业务演练

示例凭证→字段核对→分拣→条件→案卷→证据增删/撤销→受众材料预览→结果二次确认。取消不改结果，重复结果不累计。争议金额、预计金额、确认解决金额分开。

资金示例按类型单独存于会话，不覆盖消费案卷。真实文件/OCR/账户接入/机构提交均未执行。11工具执行本地合成计算或整理，结果标明预览而非实际办理。

## 验证

```powershell
python _design/ecosystem-r3/verify.py
```

```powershell
python _design/ecosystem-r3/verify_pages.py
```

```powershell
python _design/ecosystem-r3/verify_model.py
```

核心助手回归44项通过，108个路由尺寸组合通过。当前全站 `verify_pages.py` 294/294（包括布局/标题检查，并非294个独立功能）；新增 `verify_audit.py` 31/31，责任复核、事实变更失效、来源恢复与390/768/1440实拍位于 `verification/audit-2026-12-02/`。2026-12-03 融合轮新增 `FUSION.md`（生产 V16.29 → R3 逐项映射与晋级门槛）与 `verify_fusion.py` 24/24（支付宝入口参数 from/biz/order/amount/date、商家/资金分流、非法金额与日期丢弃、来源条声明“不是验真”、金额三口径不变），截图 `verification/fusion_2026-12-03/`。2026-12-03 对手功能吸收新增 `verify_upgrade.py` 21/21（今日一件事、承诺复查三态、日历、账单逐行回查）与 `verify_extra.py` 23/23（双轴判断、责任主体、订阅台账留退降档、口述提取、案卷朗读）、`verify_extra2.py` 19/19（签约前提问清单、工单分项与锁价留痕）、`verify_refund.py` 18/18（退款逐笔归属）、`verify_inventory.py` 51/51（18 屏与既有能力逐项在位盘点），截图位于 `verification/upgrade-2026-12-03/`。融合第三轮新增 `verify_uv.py` 17/17（V16 测试台；R3 已由 `uv_dryrun.py` 28/28 取代，见文末）、价保降幅（实付 vs 当前同款）与备份导入回环；`UV_PACK.md` 五人执行包、`eval_compare.py` 同题对照脚本（缺端点自动 SKIP）。融合第二轮新增 `verify_channels.py` 19→21/21（36 类找谁检索与按 id 查、MCP 七工具契约表）、`verify_pwa_backup.py` 20/20（manifest/SW 注册、囤货剩余与周均摊、示例 JSON 导出）；`verify_inventory.py` 55/55。交互35/35、工作台54/54、角色38/38、自由拖动24/24。全站报告 `verification/refinement/pages-report.json` 包含11工具、六资金草稿、消费闭环、取消/幂等、负向输入、键盘焦点、渲染降级与200%缩放。旧截图报告保留。

真实API/CORS、真机、屏幕阅读器、真人测试未验证。自动测试仅本机与mock，不能替代审美判断或真人研究。

2026-12-03 R3 测试台补回：`?test=1&code=P1&go=1` 直达，五项记完成/卡住与用时，另记看得懂/有用/还会用 1–5 与卡点原话，导出 `piaogen-r3-uv` JSON；`uv_dryrun.py` 28/28，`uv_report.py` 兼容单轮导出。测试台隐藏悬浮小票灵。当前基线 1,958 项（逻辑/交互 976、3D 964、发布包 18）。

2026-12-04 真实模型证据补上：助手页接本机 `gemma3:12b`（OpenAI 兼容回环端点），连接测试 487 ms，事实整理 8.8 s / 356 字，保证性追问 4.5 s 并明确「不能保证」；录屏 30.5 s 与 9 张截图在 `视觉概念/投稿_R3/ai/`，说明见 `AI_EVIDENCE.md`。同轮修显示层：模型输出的 `**`、`*` 记号在气泡里按纯文本清洗，不再原样露出。`verify.py` 44/44、`uv_dryrun.py` 28/28。

R3 已在 GitHub Pages 与 CloudBase 上线（缓存 `piaogen-r3-v8`），仍未投递官方表单；投稿前需确认正文、素材、URL 与 ZIP。
