# Plane 信息架构与功能改造方案

## 文档信息

| 项目 | 内容 |
| --- | --- |
| 文档名称 | Plane 信息架构与功能改造方案 |
| 版本 | v1.59 |
| 日期 | 2026-12-15 |
| 状态 | 待评审 |
| 适用范围 | `apps/web`、`apps/api`、`packages/types`、`packages/constants`、`packages/i18n` |
| 核心范围 | Wiki、客户聚合视图、全局模板库、通用自定义字段、阶段计划、AI 入口、项目概览、统一侧边栏、甘特前后置关系及 MS Project XML 导出 |
| 参考对象 | Plane 进阶版工作区与当前本地仓库实现 |

## 修订记录

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| v1.0 | 2026-12-09 | 初始方案，明确第一批建设范围、功能差异和实施顺序 |
| v1.1 | 2026-12-09 | 补充 6 项执行前置（附录 A）；补充线上 F12 实测的 UI 尺寸规格（附录 B） |
| v1.2 | 2026-12-09 | 复测并修正“创建/编辑工作项”弹窗尺寸（附录 B.8），旧实现偏大一档 |
| v1.3 | 2026-12-09 | 全量差异核查：新增附录 C（工作区/项目/布局三层实测差异清单），补甘特“显示子工作项”语义定义与改造路径 |
| v1.4 | 2026-12-09 | 按个人版定位裁剪差异清单（团队空间、账单、治理、身份不做）；客户由 CRM 台账改为“客户维度聚合视图”，新增第 19 章完整方案 |
| v1.5 | 2026-12-09 | 客户维度聚合视图 19-a~19-d 全部落地并本地实测通过（模型／迁移／CRUD／聚合接口／列表页／详情四页签／关联项目），新增 §19.9 实现落地记录 |
| v1.6 | 2026-12-09 | 三项收尾落地：项目设置客户字段、甘特子工作项父子分层收纳（附录 C.6）、客户页只读工作项页签；并补齐客户列表/详情快照的跨页缓存失效；新增 §19.10 收尾实现记录 |
| v1.7 | 2026-12-10 | 统一 Wiki 落地：`Page.page_kind` 与迁移、工作区级聚合/详情接口、Wiki 列表（三态页签＋搜索＋统一列表行）与独立页详情、新建独立页面弹窗、归档/恢复、侧栏入口、22 语言文案；客户页页面归类切换到 `page_kind`；新增 §6.8 落地状态 |
| v1.8 | 2026-12-10 | 统一 Wiki 最后一环：新增工作区级 page store（`WorkspacePage`／`WorkspacePageStore`／`EPageStoreType.WORKSPACE`），独立页面详情改为复用 `PageRoot` + `DocumentEditor`，正文可编辑并自动保存；工作区页面资源补齐改名/归档/恢复/删除/可见性/版本/副本；修掉 SQLite 下归档递归 SQL 的 UUID 绑定错误；归档/恢复/锁定/可见性写入后补详情重校验，消除顶栏徽标与只读态的滞后；§6.8 按实测结果重写 |
| v1.9 | 2026-12-10 | Wiki 列表侧补齐：列表行改为 workspace page store 实例（获得收藏星、右键菜单、归档/删除确认）、项目筛选、按来源分组、排序（键＋升降序）、父子层级缩进与折叠、更新人/更新时间列、行内操作菜单；聚合接口补 `favorites`／`sort`／`is_favorite`／`updated_by_detail`；修掉行内写操作后列表不刷新、无项目页面无法收藏、`is_favorite` 序列化 500、列表回写覆盖正文四个缺陷；§6.8 与 §14.1 按实测结果更新 |
| v1.10 | 2026-12-10 | 项目概览基础版落地：新增单请求聚合接口 `GET /projects/<id>/overview/`（状态计数＋需要关注四桶＋最近活动＋计数＋成员），新增概览页（封面/标识/名称/描述＋状态→需要关注→最近活动＋右侧属性栏，计数全部可点击）与项目导航首位入口；22 语言补 `project_overview.*` 与 `sidebar.overview`；记下两条实测纠正（本仓库没有 `text-sm`/`text-2xl` 工具类、`common.lead`/`common.target_date` 不在 `common` 块内）；新增 §9.4 落地状态与 §14.3 验收（含实测结论） |
| v1.11 | 2026-12-10 | 六项整改＋全局模板库基础版落地：①新增页面 UI 规范复核（发现并修掉 bare `TextArea` 缺外框的问题，见 §13.1.2 规则 2）；②Wiki 与客户页去掉本地搜索，搜索统一收敛到顶部命令搜索，并补齐客户实体与模板实体两条搜索通道（§9.5）；③组件复用复核清单（§13.1.3）；④⑤创建/编辑工作项弹窗两处关闭缺陷（父项弹层点外部不关、右上角 X 不关），根因为 Base UI 1.8 嵌套 modal 的 outside-press 不可用 + 外层 `onOpenChange` 空实现，修法写入附录 B.9；⑥P0-3 全局模板库基础版落地（§7.7），模板可被「新建工作项」与「新建 Wiki 页面」直接引用，`templates` 命名空间复用上游 key |
| v1.12 | 2026-12-10 | P0-4 AI 占位入口落地：侧栏新增「AI 聊天」一级入口（复用上游 `pi_chat` key 与 `PiChatLogo`，`aria-current` 与权限沿用同级），新增 `/<slug>/pi-chat/` 页面（面包屑＋居中图标＋标题＋一句规划说明，**零可点击控件**），路由登记于 `app/routes/core.ts`；i18n 仅新增 `common.ai_placeholder_description` 1 键（22 语言齐平，键总数 4 217）；新增 §8.3 落地状态并勾选 §14.4 验收 |
| v1.13 | 2026-12-10 | P1 六项全部落地并实测：①Intake 补齐前端入口（收件箱页签＋新建/接受/拒绝，后端 `ensure_default_intake` 修掉列表 404）；②项目模板（从项目保存／从模板建项目，含 applied／skipped 报告，§7.8）；③项目更新与健康度（`ProjectUpdate`＋概览健康度徽标）；④项目链接与附件（`ProjectLink`＋`ProjectAttachment`，附件服务端直存本地存储，支持 PDF/Office/压缩包，§9.6）；⑤Wiki 收藏夹（集合）与「已归档」回收站（行内恢复/删除）；⑥命令面板「最近访问」（`UserRecentVisit`，最近访问按实体正确跳转）。另修「加入收藏夹」对项目页 404、`IssueFavoriteLiteSerializer` 补齐工作项标题与 `/browse/<标识>-<序号>` 路径；新增 §13.1.4 区块规范、§14.6 P1 验收、附录 B.10 踩坑记录 |
| v1.14 | 2026-12-11 | P2 第一批「里程碑＋发布」落地并实测：新增 `Milestone`／`Release` 模型与迁移 0132、`Issue.milestone`／`Issue.release` 外键、里程碑/发布 CRUD 接口（含 `total_issues`／`completed_issues` 进度与 `released_at` 派生）、跨项目 IDOR 校验；前端新增里程碑页与发布页（列表＋进度条＋逾期标记＋状态/发布动作＋创建编辑弹窗）、项目导航两项、工作项侧栏里程碑/发布选择器；新增 §11.7 P2 口径、§14.7 P2 验收、附录 B.11 踩坑记录（工作项 store 字段白名单、原生日期输入、`SelectTrigger` 属性名） |
| v1.14.1 | 2026-12-11 | 边界收口：工时（Time tracking）与工作日志属“人×项目×时间段”的多人统计口径，个人版不建，统一移入 §3.2 非目标，并从 §10、§11.7、附录 C.7 移除条目；§3.2 同步删除已交付的 Milestones／Releases 两项非目标；附录 C 的里程碑/发布行改为已完成 |
| v1.15 | 2026-12-11 | 三项遗留补齐并实测：①工作区级导入页 `/settings/imports`（新增工作区导入历史接口 `GET /workspaces/<slug>/imports/`，共享导入面板同时服务工作区页与项目页，项目页整页重写为同一组件，项目设置补「导入」入口）；②Wiki 页面标签（复用 `Label(project=null)`＋`PageLabel`，新增工作区页标签 CRUD 与页面打标接口，Wiki 列表标签筛选＋行内标签 chip＋行内「标签」菜单，设置页 `/settings/page-labels`）；③集成入口常量对齐（`WORKSPACE_SETTINGS` 补 `integrations`，设置页补面包屑与标题，修复该页此前因访问键缺失被判“无权限”）；新增 §11.7.2、§14.8，附录 C.3 对应行改为已完成 |
| v1.16 | 2026-12-11 | 新增两项互操作与计划协同评估：①工作项导出匹配 Microsoft Project，确定采用 MSPDI XML 单方向导出，不直接生成 `.mpp`；②甘特图前后置关系、拖拽连线、冲突标红、删除与日期级联。结合现有导出链路、`IssueRelation` 模型、关系 API 和甘特预留开关完成差距分析；新增 §11.8、§14.9、§21，状态均为“已评估、待实施”，未修改功能代码 |
| v1.16.1 | 2026-12-11 | 修正 MS Project 的 WBS 设计：区分任务大纲、`OutlineNumber`、`WBS` 与受控业务编码；单项目单 XML，按完整 `Issue.parent` 链深度优先生成层级和结构码，周期／模块不占 WBS 层级；父项是否有导出子项决定 Summary；补充孤儿父链、环、跨项目父项、父项汇总日期和稳定追溯规则。撤回“多项目合并 XML、周期可能形成摘要节点、里程碑默认插入任务树”的含混口径 |
| v1.17 | 2026-12-11 | 结合 ClickUp Gantt 示例补充左侧可配置表格与前后置关系输入设计：工作项列固定，工期、前置、后置、日期、负责人、状态等列可显隐／排序／调宽；依赖单元格可输入 Plane 工作项标识搜索并结构化编辑，另定义 `M071-12:FS` 高级表达式；明确当前仅 FS／SS／FF、零 Lag，完整 MS Project 的 SF 和 `+2d` 等输入需要扩展关系模型；左侧固定 360px 改造为动态宽度并同步所有时间线坐标 |
| v1.18 | 2026-12-11 | 按新需求升级统一计划模型：①纳入工作区通用自定义字段系统（定义、项目启用、选项、工作项值、动态表单与甘特／列表列）；②支持 `3FS+2D`，关系增加有符号 Lag，D 按后置工作项日历解释；③Cycle 业务语义改为阶段，权威 WBS 改为项目 `1` → 阶段 `1.1` → 根工作项 `1.1.1` → 子工作项 `1.1.1.1`；④左侧表格与右侧时间线共用同一行注册表、Task ID、WBS、折叠和选择状态；⑤新增 DHTMLX Community 适配验证候选，不采用其在线导出，不假定免费版含自动排程／日历／WBS。新增 §22、§23，并替代 §21 中冲突的旧口径 |
| v1.19 | 2026-12-11 | 纠正甘特技术路线：**不替换 Plane 现有甘特组件**，新增 Plan API＋独立 Java/MPXJ 无界面排期服务；DHTMLX 原型降级为历史交互研究。完成 MPXJ 16.10.0 实测，42 项功能断言全过并连续重跑，覆盖 `3FS+2D`、WBS、FS±Lag、日历、多前置、级联、自动／手动、成环拒绝及 MSPDI 回读。排期依赖改为独立 `IssueScheduleDependency`，不再复用 `IssueRelation`；新增自动任务可能提前日期的风险口径、手动任务保护、`dry_run` 变化集和跨视图影响控制。重写 §11.8、§14.9，新增权威 §24 |
| v1.20 | 2026-12-12 | 按 HTML 评审纠正四项交互：普通拖动不再弹确认框，后台静默计算、单事务生效并提供撤销；显式预览只保留给整项目重排／批量操作。字段配置移至左栏表头末尾的常驻“＋”，字段明确分为 Plane 系统属性、计划专用字段和通用自定义字段，自定义字段与工作项详情属性同源。左栏改为固定宽度，列总宽超出后在左栏内部横向滚动，“＋”固定在表头右缘。新增最高优先级交互口径 §25 |
| v1.21 | 2026-12-12 | 确认日期只到日、导出默认 08:00～17:00，沿用 `start_date`／`target_date` 不新增计划字段；据此新增 §26：日精度边界规则、Lag 只接受整工作日、自动任务必须写 SNET 约束（实测无前置自动任务会被拉到项目开始日）、单拖只后推不提前。补齐 §24.5 的 `apply`／撤销契约，修正 §23.5、§24.11、§25.2 与 §23.4.3 的过期和冲突表述 |
| v1.59 | 2026-12-15 | 落地 §29 的最后一步**MCP 服务**：新增 `POST /mcp/`（JSON-RPC：initialize / ping / tools/list / tools/call，Bearer 令牌鉴权，挂在 `/api/` 之外不走会话中间件）+ `McpAccessToken`（迁移 0140，只存 sha256，明文只返回一次）+ 工作区令牌管理端点；9 个工具中读走 ORM、写全部转成内部 API 调用（`APIRequestFactory` + `force_authenticate` + `resolve`），因此并发令牌、排期引擎、撤销与体检口径与界面一致；`set_dates` 复用「先写日期再 recalculate」的顺序；前端加「设置 → MCP 服务」页（发/吊销令牌、接入地址、工具清单），原「AI 聊天」占位页改为 MCP 接入指引、侧栏文案同步改名。踩坑记录：令牌签发人不能用 `created_by`（`BaseModel.save()` 会用 crum 当前用户覆盖，无中间件场景变 `None` 导致全部 401），改用显式 `user` 外键。新增 §29.8 落地细节。冒烟新增 6 条全绿。 |
| v1.58 | 2026-12-15 | 落地 §29 的第 0 步**计划分层**：新增 `ProjectPlan`（内部/客户/GPM/自定义，每项目一份默认计划、同类型唯一）+ `Issue.plan`（保存时兜底归默认计划）+ 迁移 `0139`（每项目回填「内部计划」，历史行全归入）；`plan_service` 的 9 个函数与 14 个端点按 `plan_id` 作用域，依赖边双向过滤、跨计划建依赖直接 400、前置候选只从同计划里选；`GET issues?plan=` 让列表/看板同一口径；前端加 `ProjectPlanStore` 与甘特顶部「计划切换器」（新建/改名/删除，切换即换整张表），甘特等计划列表到位再取行、快速新建带当前 `plan_id`、导出与体检都按当前计划。`plan_version` 与变更批次仍刻意保留项目级。新增 §29.10。单测 84 passed、冒烟新增 11 条全绿、`tsc` 0 错。 |
| v1.57 | 2026-12-15 | 落地「成员 → 责任角色」：新增工作区级 `ResponsibleRole`（`name` + `position`，无账号、无邀请、无权限矩阵），`Issue.responsible_role` 直连；工作项属性面板里的「负责人（成员多选）」替换为「责任角色单选」，与 `calendar_id`/`milestone_id` 同走 `responsible_role_id` 写入面；新增「设置 → 责任角色」页（增改停用删，删时自动解绑工作项）；角色列表建在工作区一级，避免各项目各建一套词表。 |
| v1.56 | 2026-12-15 | 落地 §29 的两项视图：①**计划变更记录**（`plan/batches/` GET 回最近 30 批，甘特头部抽屉倒序展示「谁·何时·哪几行从什么日期到什么日期／哪个开关从什么到什么」，可单批撤销，409 冲突原样提示）；②**计划体检**（`plan/health/` 一次算完摘要行不一致、里程碑带工期、无日期、越过完工日、断线，甘特抽屉与项目概览「计划健康」卡片共用同一份结果）。同时执行删减：Intake 路由与侧栏入口移除（不做受理与审批流）、项目概览去掉 Updates 卡片只留活动日志；`通知多级偏好`与`模板库团队共享`经查证本仓库从未实现，无需改动。§29 剩下的是计划分层、导入、MCP 与成员→责任角色。 |
| v1.55 | 2026-12-15 | 锁定多计划的三条口径：客户计划完全另起（对照表改为手工挂接、可空、可选）、不做自动顺延（客户日期通常宽于内部，只提示）、GPM 为独立第三份计划。新增 29.1.3：版本不是工作项，但每个版本在所属计划里生成一个「发布 VX」里程碑行（`release_milestone_issue`）。 |
| v1.54 | 2026-12-15 | 纠正 §29 的版本假设：客户计划与内部计划连**任务名与行数都不同**，不能用标签/组合视图合并，改为「一个项目多份计划」（`ProjectPlan` + `Issue.plan_id`，依赖/编号/汇总/浮动/完工日按计划独立，跨计划用 `PlanDeliveryLink` 做支撑关系与风险传导）。落地顺序改为计划分层先行。 |
| v1.53 | 2026-12-15 | ①撤销覆盖计划开关：约束（SNET/ASAP）、任务模式（自动/手动）、里程碑标记现在都进撤销批次（批次 payload 新增 `fields`），里程碑顺带记录被压掉的完成日；②「我的工作」重做：删掉右半边个人资料卡（封面/头像/加入时间/时区）与切换按钮，改为页面内「按项目」汇总表，整页变成所有项目的任务合集；③新增 §29 方案：基线／版本／变更记录／体检／导入／MCP 的口径与落地顺序。 |
| v1.52 | 2026-12-15 | 关键路径与连摘要收口：①浮动时间表随依赖接口一次下发（`metrics`），甘特条对关键任务（浮动 0 天）整根标红并带「关键任务（浮动 N 天）」提示；②连到汇总行不再是「只报冲突」，改为按整组平移后代（手动计划与锁定开始日的子项不动，锁定导致推不动时报明确原因）；③修两处实际缺陷——改工期后撤销不回滚工期（本行 target_date 变更没进撤销批次）、连摘要平移后汇总行新日期写不回库；④补测试：单测 73 passed、冒烟新增 3 条断言。新增 §28.32。 |
| v1.51 | 2026-12-14 | 计划交互五连补：①里程碑任务类型（`is_milestone` 标记列 + 迁移 0137，零工期、甘特菱形、左栏 0 天、MSPDI `<Milestone>1</Milestone>`）；②删摘要行不再连带删子项（CASCADE → 删除前把子项提升到最近的未被删祖先，单删/批删都接）；③甘特新增行自动 FS 链接到上一行；④`Alt+Shift+→/←` 大纲缩进与升级；⑤左栏工期改为可键入的整数天（新接口 `PATCH …/plan/work-items/<id>/duration/`，开始日不动、完成日按这一行自己的日历重算、后置顺延）。单测 68 passed、冒烟新增 8 条断言全绿、`tsc` 0 错、oxlint 0 error。新增 §28.31。 |
| v1.50 | 2026-12-14 | ①任务级日历真正进排期（此前只写库、引擎与导出都按项目默认日历）：`PlanTask.calendar` + 依赖边用后置自己的日历、SF 反推用前置自己的日历；导出按任务拆多份 `<Calendar>` 并逐行写 `CalendarUID`，顺带修掉同一 `<Task>` 内 `<Manual>` 写两次。②新增浮动时间（Total Slack）只读派生：`compute_float` 以「尾部余量 → min(后继浮动＋边余量)」收敛，摘要行与手动计划行不计；③WBS 与浮动时间落到工作项属性面板（新增 `GET …/plan/work-items/<id>/metrics/`，前端 `IssuePlanMetricsRows` 两行，关键任务带红色标记，不适用时按原因码出中文说明）。范围裁剪登记：不做后推法作为排程方向、不做从完成日倒排、不做 MSO/MFO/FNLT/ALAP、不做前置任务图形化编辑 tab，工期只要工作日整数天。计划域单测 62 passed、冒烟新增 2 条 metrics 断言全绿、`tsc` 0 错、oxlint 0 error、`sync:check` 20 个语言全 100%。新增 §28.30。 |
| v1.49 | 2026-12-14 | 甘特连线交互收敛（悬停只留 ×）、四种关系建链后即刻对齐（只对本边后置 pull）、SF 保护①放宽为不夹取；P1 三处 404 全修（dashboards 入口、`/invitations/`、裸 `settings/profile` 路由兜底）；P2 约 15 处汉化补漏，`TODO: Translate here` 清零；P3 删死 state 与裁剪残留变量、`ui-design-runs/` 出库。计划单测 73 passed、冒烟全绿、`tsc` 无错、oxlint 0 error。新增 §28.29。 |
| v1.41 | 2026-12-13 | 按缺陷审计清单逐条闭环：P1-1（Wiki 项目页走 `ProjectPageService` 并按 `project_ids` 改跳转）、P1-2（撤销校验版本＋逐条比日期，409 带冲突清单不写库）、P1-3（SF 建链只允许本边后置拉早，无关行不再被拽走）、P1-4（调休日导出 `08:0:00` 改 `08:00:00`）；P2-1（日历搜索窗口按 Lag 放大）、P2-2（字段宽度／排序非法值 400）、P2-3（导入未知状态改行错误）、P2-4（父项汇总扩到 PATCH 与导出）、P2-5（`bool("false")` 与 GET 建日历）；P3-2/3/4/5/6/7/8/9。单测 65 条、`manage.py check`、`tsc`、`react-router build` 全过，冒烟新增 3 条撤销断言并全绿。新增 §28.21。 |
| v1.40 | 2026-12-13 | 计划层接口回归：`plan_api_smoke.py` 断言由 27 条扩到 36 条，新增读模型（`outline`／`constraints`）、开始约束（SNET／ASAP／无开始日 400）、导出的 `<Calendars>` 7 天与 `<ExtendedAttributes>` 中文别名＋字段值；脚本改为跑完自删临时工作区，并清掉历史遗留的 7 个 `smoke-*` 空工作区。跨视图一致性补了数据侧核对（列表接口日期与甘特写库一致），视觉侧仍待真实窗口回归。新增 §28.20。 |
| v1.39 | 2026-12-13 | 明确不做资源与成本：资源池／资源日历／费率／成本汇总全部移出范围，MSPDI 导出不写 `<Resources>`／`<Assignments>`，负责人只作普通属性（左栏列与详情选择器）。上一版临时加的“补资源段”改动已回滚，导出回到 v1.37 形态；新增 §28.19 并在 §3.2 非目标登记。 |
| v1.37 | 2026-12-13 | 导出封闭与左栏可调宽：①MSPDI 补 `<Calendars>`（7 天 DayWorking + 工时）与 `<Exceptions>`（假期／调休补班），项目与任务都写 `CalendarUID=1`，避免 Project 打开后按纯周末重算工期（2222 项目导出带出 44 条例外）；②补 `<ExtendedAttributes>`，项目自定义字段映射 `Text1…Text30`（188743731 起），每任务按 `(sequence_id, field_id)` 写值，定义与取值由 `plan_service.custom_field_export()` 提供；③左栏每个列头右缘加调宽手柄，拖动即时改宽、松手落库，总宽仍受容器 55% 封顶后转栏内横滚（实测 WBS 64→144、回读一致）；④拖动后 `changes` 非空时提示「已按依赖联动调整 N 项日期」。单测 42 条、ruff、`tsc`、`react-router build` 全过。 |
| v1.36 | 2026-12-13 | 冲突收口：①SF 反推早于项目开始日改为“不写日期 + 报冲突”（原先会夹到项目开始日写库，等于把任务排进历史）；②`conflicts` 回包带 `link`（id／两端序号／类型），前端连线画红色虚线、左栏「前置任务」红字、建链与拖动 toast 转 warning；③新增 `GET/PATCH .../plan/work-items/<id>/constraint/`（ASAP｜SNET，带 `plan_version`），`dependencies` 回包附带 `constraints`（只有 SNET 才出现），左栏新增可开关的「开始约束」列，点一下锁／解锁当前开始日。排期单测 28 条、ruff、`manage.py check`、`tsc`、`react-router build` 全过。 |
| v1.35 | 2026-12-13 | SF 收口到“前置的开始”：引擎补反向传导——后置完成被拖到边界之后时，按 MS Project 口径把前置的开始（连带完成）顶到后置完成之后，只有在显式重算（`pull`）时才反过来把后置拉回边界；同时修掉 `reschedule` 里挂在 start 分支上的过时 SF 注释（SF 的边界是 finish，永远不会走那条分支）；新增 2 条单测（拖动推前置／重算拉后置），排期单测 27 条全过，ruff 通过。 |
| v1.34 | 2026-12-13 | WBS 上线：计划接口随依赖回包附带 `outline`（`sequence_id -> "1.2.3"`），与 MSPDI 导出共用同一套大纲号算法（`plan_mspdi.outline_numbers`），界面左栏 WBS 列与导出文件永远一致；前端 store 存 `outline` 并提供 `getOutline`，左栏 WBS 列可开关。“＋”菜单容器改为 Plane 下拉同一套 token（`border-strong` + `shadow-raised-200` + `p-1` + `rounded-sm` 项 + `bg-layer-1` 悬停）。 |
| v1.33 | 2026-12-13 | P1 排期引擎审计修复：FS／SF 的 Lag 基准改回 MS Project 口径（FS+1 不再等于 FS+0，SF+0 不再整体晚一天）；收敛判定先判“无变化”再判签名，入场状态计入签名集，正常计划不再被误判为震荡；真环时整批回滚内存日期并抛 `PlanOscillationError`，视图统一转 409 `{error, version, oscillated}`，不写半成品；recalculate 新增 `pull` 参数（默认只后推），并把重算＋批次＋版本自增收进同一事务；前端重算改走 store 写通道（带锁令牌、采纳新版本、失败按震荡／过期分流提示）。 |
| v1.32 | 2026-12-13 | P3-h 左栏列体系收口：新增 `plan-columns.ts` 作为列字典（宽度／对齐／中文名唯一来源），表头与行共用同一套宽度与内边距，“＋”改为绝对定位不再挤占列宽，解决“持续时间／前置任务与数值错位”；内置字段（开始日期、截止日期、责任人、状态、优先级、前置任务、持续时间）全部可在“＋”里开关，菜单按 Plane token 重做（内置字段／自定义字段两段、边框与阴影、字号统一）；字段值改为根组件按屏批量拉取一次；修 `getFieldValues` 查询参数（`params` 包裹）。后端 `BUILTIN_COLUMN_KEYS` 同步扩充。 |
| v1.31 | 2026-12-12 | P3-g 真实数据库联调：用 `plane.settings.single_user`（SQLite + 文件缓存，无需 Docker／Postgres／Redis）跑通迁移 0133–0135，并新增 `apps/api/scripts/plan_api_smoke.py` 对字段／字段值／列布局／依赖／409 版本冲突／撤销／MSPDI 导出做 27 条断言，全部 PASS。 |
| v1.30 | 2026-12-12 | P3-f 列顺序拖拽：表头列名可拖拽换位（名称列钉最左，与 ClickUp 一致），落位即写回 `PlanColumnPreference`，行内单元格按同一份列序渲染，改序后左栏与表头始终对齐。前端 tsc 改动文件 0 错误、oxlint 0 error。 |
| v1.29 | 2026-12-12 | P3-e 字段库与可配置列：新增 `IssueCustomField`（文本／数字／日期／下拉／成员）、`IssueCustomFieldValue`（JSON 值 + 唯一约束）、`PlanColumnPreference`（按用户存列布局）；四个接口开放字段 CRUD、批量取值与单格写入、列布局读写；甘特表头加 ClickUp 式“＋”菜单（勾选列／建字段／删字段），行内单元格就地编辑，列宽随字段定义回写。迁移 0135，check／makemigrations --check／ruff／49 项单测通过，前端 tsc／oxlint 0 错误。 |
| v1.28 | 2026-12-12 | P3-d 计划层收口：MSPDI 导出（08:00／17:00、Relation Type 0–3、Lag 按十分之一分钟）；plan_version 乐观锁（冲突 409 并回带当前版本）；PlanChangeBatch 撤销批次（连线与左栏 toast 可撤销）；非甘特视图订阅版本号自动重取；表头不写关系文本、左栏与 ＋ 列配置仍待下一批。后端 49 项单测通过，前端 tsc／oxlint 0 错误。 |
| v1.27 | 2026-12-12 | P3-c 左栏落地：计划数据收进 `projectPlan` store（按项目缓存依赖与前置表达式，写后按需 bump）；左栏名称与工期之间加固定 96px“前置任务”列，点击即改 `3FS+2D` 简写、Enter 提交、错误按后端提示；表头加同宽列名，Epic 甘特不显示。tsc／oxlint 0 错误。 |
| v1.26 | 2026-12-12 | P3-b 前端接线第二批：甘特内容区叠加 SVG 依赖层（四种关系锚点、圆角正交折线、12px 命中带、悬停跟随光标的 ×、端口拖拽建链按落点定关系）；新增 `projectPlan` 刷新令牌与拖动工期后的 `/plan/recalculate/` 调用，建链即按最新日期重排；未改任何现有甘特外观。几何断言 4 条关系 + 落点矩阵通过，tsc／oxlint 0 错误。 |
| v1.25 | 2026-12-12 | 按 v1.24 定稿开始落代码（P3-a 后端第一批）：新增 `IssueScheduleDependency` 表与 `Issue.plan_constraint`（ASAP／SNET）及迁移 `0133`；新增表达式解析、纯函数排期引擎（FS／SS／FF／SF＋整工作日 Lag、SNET 锚点、只后推、循环保护）与 Django 适配层；开放依赖 CRUD、前置表达式读写、整项目重算四组 API；前端补类型与服务。39 项单测、`manage.py check`、`makemigrations --check`、ruff、oxlint 全部通过。下一批做甘特连线与左栏表达式单元格。
| v1.24 | 2026-12-12 | 甘特工具栏改为“默认全自动”：删除“自动排期”复选框、“项目成员”“预览排期”三个控件，只保留一枚被动状态徽标“⟳ 自动排期 · 改即生效”。排期不再是可选项——有依赖与日历，日期就由依赖推导；操作意图由用户手势本身表达，不再二次确认。同步改写 §24.6（原 preview／commit 政策）、§25.1 操作表（删掉“点击预览排期”一行）、§27.5（成员入口只在设置里，甘特不再提供按钮），并新增 §28。
| v1.23 | 2026-12-12 | 按实机截图修正删除件定位：× 由“指针右上偏移 9／11 px”改为**以光标为圆心**（left=x−9、top=y−9），并设 pointer-events:none，删除动作改绑连线本体（12 px 透明命中带 + title 提示），消除“指针压住 × 使 × 隐藏再复现”的闪烁；§27.3 六条规则与 §27.9 验收表（悬停定位、点击线身删除）按实测值重写（圆心 751,403 = 指针 751,403）。| v1.22 | 2026-12-12 | 甘特右侧依赖改为纯图形操作：删除关系编辑弹窗，拖端口建链、落点决定 FS／SS／FF／SF，建链／改类型后立即按新依赖重排（可撤销），矛盾时检测震荡并提示。删除改为悬停时“×”跟随光标（ClickUp 式），离开即消失。连线改为按类型决定起止边的正交折线并做 7 px 圆角（SS／SF 左缘出线，FF／SF 右缘进线），线上不再写 `+2D`／`SS` 文字。任务条补齐三段式命中：条身平移、左右缘 7 px 缩放工期、条外端点小圆拉关系。新增成员入口说明（工作区→项目两级）。SF 经 MPXJ 实测（MSPDI `Type=2`）纳入首版，语义为“后置完成不晚于前置开始”，并加两条保护：结果早于项目开始日不写入、显式画 SF 才允许把后置拉早。同步修正 §26.3 的“首版不开放 SF”、§26.5 的“建链不改日期”，新增 §27 |

## 目录

1. [背景与问题](#1-背景与问题)
2. [现状调研](#2-现状调研)
3. [建设目标与边界](#3-建设目标与边界)
4. [总体设计原则](#4-总体设计原则)
5. [目标信息架构](#5-目标信息架构)
6. [统一 Wiki 方案](#6-统一-wiki-方案)
7. [全局模板库方案](#7-全局模板库方案)
8. [AI 入口方案](#8-ai-入口方案)
9. [项目概览方案](#9-项目概览方案)
10. [其他功能差异与规划](#10-其他功能差异与规划)
11. [分阶段实施计划](#11-分阶段实施计划)
12. [权限、归档与数据规则](#12-权限归档与数据规则)
13. [UI 与非功能要求](#13-ui-与非功能要求)
14. [测试与验收标准](#14-测试与验收标准)
15. [主要风险与控制措施](#15-主要风险与控制措施)
16. [参考资料](#16-参考资料)
17. [附录 A：执行前置条件](#17-附录-a执行前置条件)
18. [附录 B：UI 尺寸规格（线上 F12 实测）](#18-附录-bui-尺寸规格线上-f12-实测)
19. [客户维度聚合视图方案](#19-客户维度聚合视图方案)
20. [附录 C：进阶版差异全量核查（实测）](#20-附录-c进阶版差异全量核查实测)
21. [MS Project 导出与甘特前后置关系方案](#21-ms-project-导出与甘特前后置关系方案)
22. [通用自定义字段系统](#22-通用自定义字段系统)
23. [统一甘特行模型、阶段 WBS 与 FS Lag](#23-统一甘特行模型阶段-wbs-与-fs-lag)
24. [保留 Plane 甘特的 MPXJ 排期服务方案](#24-保留-plane-甘特的-mpxj-排期服务方案)
25. [v1.20 甘特交互纠偏：单拖免确认、表头加列与固定左栏](#25-v120-甘特交互纠偏单拖免确认表头加列与固定左栏)
26. [v1.21 日期精度与排期约束口径](#26-v121-日期精度与排期约束口径)
27. [v1.22→v1.23 纯图形依赖操作与 SF](#27-v122v123-纯图形依赖操作与-sf)
28. [v1.24 默认全自动：删掉工具栏三个控件](#28-v124-默认全自动删掉工具栏三个控件)

---

## 1. 背景与问题

当前版本已经完成项目工作日历、工作项和甘特图等能力建设，但整体信息架构仍主要沿用社区版。与 Plane 进阶版相比，存在以下差距：

1. 缺少统一 Wiki，项目页面分散在各个项目内，无法跨项目发现和管理。
2. 缺少全局模板库，模板如果仅放在设置中，入口过深且使用链路不完整。
3. 缺少 AI 的一级入口，现有编辑器 AI 能力没有统一的产品承载位置。
4. 项目缺少概览页，项目状态、风险、活动和属性分散在不同页面。
5. 新功能入口和页面布局需要统一设计，避免形成多套导航、卡片和属性面板样式。
6. Intake、项目更新等能力与进阶版仍存在差异，需要明确建设优先级，避免一次性堆叠大量空壳功能。

本方案以“统一信息架构、复用已有能力、形成真实业务闭环”为原则，优先完成 Wiki、模板库、AI 入口和项目概览。

## 2. 现状调研

### 2.1 Plane 进阶版可见能力

| 功能 | 进阶版表现 | 对本方案的启示 |
| --- | --- | --- |
| Wiki | 独立产品区，包含主页、资料库、集合、共享、私有、归档和回收站 | 可借鉴文档层级，但不照搬独立产品栏，也不将其做成单纯的项目页面集合 |
| AI | 独立产品区，包含对话、技能、用量、分析和记忆 | 第一阶段只建立入口，具体能力另行规划 |
| 模板 | 位于“设置 → 工作 → 模板”，覆盖项目、工作项和页面 | 模板应提升为一级入口，并接入实际创建流程 |
| 项目概览 | 包含封面、描述、状态、最新动态、需要关注、活动、属性和对象计数 | 优先使用本地已有数据构建真实概览，后续再补项目更新和 Milestones |
| 项目导航 | 包含概览、工作项、周期、模块、发布、视图、页面和 Intake | 概览应置于项目导航首位，其他能力按优先级补齐 |
| 工作区设置 | 可见团队空间、计划、客户、工作日志、模板和治理等入口 | 按个人版裁剪：团队空间、账单、治理、身份不做；客户改为聚合视图（§19） |

### 2.2 当前仓库可复用能力

#### 页面与文档

当前 `Page` 模型已具备：

- 工作区归属；
- 页面正文、JSON/HTML 描述及版本；
- 父子页面关系；
- 公开、私密访问属性；
- 页面归档时间；
- 页面锁定、排序、图标等属性；
- 通过 `ProjectPage` 与项目建立关联。

因此，统一 Wiki 应复用现有页面实体、编辑器和版本能力，而不是重新建设第二套文档系统。

#### 项目与统计

当前项目模型已具备：

- 项目封面、图标和描述；
- 项目负责人、成员、开始日期和目标日期；
- 工作项、周期、模块、视图、页面、日历等功能开关；
- 项目归档时间；
- 项目分析和工作项活动数据。

这些能力可以直接支撑项目概览的基础版本。

#### Intake 与 AI

- Intake 已有后端模型、API 和部分前端 service，主要缺页面路由、项目导航和完整前端体验。
- 当前 AI 主要用于编辑器和描述辅助，不应将新 AI 入口做成已有编辑器 AI 的简单重复。

### 2.3 当前主要缺口

- 无 Wiki 页面聚合路由和工作区级页面管理接口。
- 无全局模板模型、模板库页面和模板应用流程。
- 无项目概览路由和项目级综合展示。
- 无独立 AI 产品入口。
- Intake 有后端基础但缺完整前端入口。
- 项目更新、Teamspaces、Initiatives、Customers 等没有完整全栈实现（Milestones／Releases 已在 v1.14 补齐，见 §11.7.1）。

## 3. 建设目标与边界

### 3.1 建设目标

1. 在现有单侧边栏中增加 Wiki、模板库和 AI，保持导航简单、统一。
2. 建立同时包含独立 Wiki 页面和项目页面的统一文档入口。
3. 保证项目归档后，其页面仍可在 Wiki 中发现，并明确标记归档状态。
4. 建立全局模板库，并优先打通工作项和页面模板的创建、管理和使用闭环。
5. 增加项目概览，集中展示真实项目数据、风险和属性。
6. 为后续 AI 能力建设保留明确入口，但第一阶段不实现未规划的 AI 功能。

### 3.2 非目标

第一阶段不包含：

- AI 对话、技能、记忆、用量和分析等具体功能；
- 工作日志与工时（Time tracking）：两者都以“人 × 项目 × 时间段”的多人统计为前提，个人版不建；个人侧的进展留痕由项目更新（§9.6）与工作项活动流承担；
- **资源与成本**：不建资源池、资源日历、费率与成本汇总；MSPDI 导出也不写 `<Resources>`／`<Assignments>`，负责人仍只作为普通属性存在（详见 §28.19）；
- Teamspaces、Initiatives、Customers 和工作空间治理；
- 云端账单、试用、升级引导等商业化能力；
- 为追求页面数量而增加不可用按钮或虚假数据。

## 4. 总体设计原则

1. **单一边栏**：不复制进阶版最左侧 Work / Wiki / AI 产品栏。
2. **统一壳层**：页面标题、操作区、页签、列表、空状态和属性栏采用同一套布局规则。
3. **优先复用**：复用 Plane 现有模型、组件、编辑器、权限和统计接口。
4. **不复制数据**：Wiki 是统一视图，不复制项目页面正文或建立重复页面。
5. **真实可用**：只展示已有真实数据或已完成功能，不提前放置假页签和假操作。
6. **归档不丢失**：归档是状态变化，不等于从合集删除。
7. **权限不扩大**：进入 Wiki 或模板库后，不得绕过项目、页面或工作区权限。
8. **分阶段交付**：先完成四个核心能力，再推进 Intake、项目更新和其他进阶功能。

## 5. 目标信息架构

### 5.1 工作区侧边栏

默认顺序如下：

1. 首页
2. 草稿
3. 我的工作
4. 便签
5. **Wiki**
6. **客户**
7. **模板库**
8. **AI**
9. 工作区
   - 项目
   - 视图
   - 分析
   - 归档

Wiki、客户、模板库和 AI 均直接位于便签之后，与现有一级导航项同级。个人版不设团队空间入口。

### 5.2 项目导航

默认顺序如下：

1. **概览**
2. 工作项
3. 周期
4. 模块
5. 视图
6. 日历
7. 页面
8. 里程碑（v1.14 起常显，访客只读）
9. 发布（v1.14 起常显，访客只读）
10. Intake（前端补齐且项目开启后显示）

### 5.3 新增路由

| 功能 | 建议路由 |
| --- | --- |
| Wiki 首页 | `/:workspaceSlug/wiki` |
| 独立 Wiki 页面详情 | `/:workspaceSlug/wiki/:pageId` |
| 客户列表 | `/:workspaceSlug/customers` |
| 客户详情（概览/项目/页面/Wiki） | `/:workspaceSlug/customers/:customerId` |
| 全局模板库 | `/:workspaceSlug/templates` |
| AI 入口 | `/:workspaceSlug/ai-chat` |
| 项目概览 | `/:workspaceSlug/projects/:projectId/overview` |
| 项目里程碑 | `/:workspaceSlug/projects/:projectId/milestones` |
| 项目发布 | `/:workspaceSlug/projects/:projectId/releases` |

项目页面继续使用原有项目路由，不改变既有链接和项目上下文。

## 6. 统一 Wiki 方案

### 6.1 产品定位

Wiki 同时承载两类内容：

1. **独立 Wiki 页面**：属于工作区，不依附具体项目。
2. **项目页面合集**：聚合当前用户有权访问的所有项目页面。

项目页面仍保留在项目内，Wiki 只增加统一发现、筛选和访问入口。

### 6.2 页面结构

Wiki 首页采用顶部页签和统一列表，不新增永久产品侧栏。

| 页签 | 内容 |
| --- | --- |
| 全部 | 独立 Wiki 页面及所有可访问项目页面，包含归档状态记录 |
| 独立 Wiki | 仅显示工作区级页面，支持父子层级 |
| 项目页面 | 显示项目页面，支持按项目筛选和分组 |
| 已归档 | 集中查看已归档页面及归档项目中的页面 |

顶部操作包括：

- 新建独立 Wiki 页面；
- 搜索；
- 项目筛选；
- 状态筛选；
- 更新时间排序。

### 6.3 列表字段

| 字段 | 说明 |
| --- | --- |
| 页面名称 | 页面图标、名称及父子层级 |
| 来源 | “独立 Wiki”或所属项目名称 |
| 所属项目 | 项目标识与名称；独立 Wiki 显示为空 |
| 更新信息 | 更新人和更新时间 |
| 状态 | 正常、已归档、项目已归档 |
| 操作 | 打开、收藏、归档、恢复、删除等权限内操作 |

### 6.4 页面打开规则

- 独立 Wiki 页面进入 `/wiki/:pageId`。
- 项目页面进入原有 `/:workspaceSlug/projects/:projectId/pages/:pageId`。
- 项目页面继续复用项目编辑器、协作、权限和面包屑。
- Wiki 合集不重新实现一套项目页面编辑器。

### 6.5 归档显示规则

1. 项目归档后，其页面仍保留在 Wiki 合集中。
2. 页面自身归档后，页面记录仍保留，并显示“已归档”徽标。
3. 项目归档但页面未归档时，显示“项目已归档”，与页面自身归档区分。
4. 归档页面和归档项目页面默认只读。
5. 只有被明确删除并进入回收站的页面才从默认合集移除。
6. 项目页面聚合接口不得沿用“排除归档项目”的过滤条件。

### 6.6 数据模型建议

复用：

- `Page`
- `ProjectPage`
- `PageVersion`
- 现有页面编辑器与版本能力

建议新增：

- `Page.page_kind`：`wiki | project`
- 存量页面迁移默认值：`project`
- 独立 Wiki 页面：`page_kind=wiki`，不建立 `ProjectPage` 关联
- 项目页面：`page_kind=project`，继续通过 `ProjectPage` 关联项目

不直接复用现有 `is_global` 作为独立 Wiki 标识，避免改变已有搜索语义。

### 6.7 工作区级 API 建议

新增工作区级页面接口，支持：

- 独立 Wiki 页面创建、读取、更新和归档；
- 跨项目页面聚合；
- `page_kind`、项目、归档状态和关键字筛选；
- 返回项目摘要，包括项目 ID、名称、标识和归档时间；
- 返回页面来源、父页面、更新信息和访问权限。

权限查询必须分别处理：

- 独立 Wiki 公开页面；
- 当前用户拥有的私密页面；
- 当前用户可访问的项目页面；
- 归档项目页面的只读访问。

最终落地的接口拆分（v1.8）：聚合列表与创建放在 `/wiki/pages/`；单页的读、改名、归档、可见性、描述、版本、副本放在 `/pages/<page_id>/` 下的工作区级页面资源，与项目页面资源 `projects/<project_id>/pages/<page_id>/` 一一对应，前端因此可以用同一套编辑器对接两种页面来源。

### 6.8 落地状态（v1.8）

已落地并通过本地实测：

| 能力 | 实现位置 | 说明 |
| --- | --- | --- |
| `page_kind` 字段 | `apps/api/plane/db/models/page.py`＋迁移 `0129_page_kind` | 取值 `wiki` 或 `project`，默认 `project`，带索引；存量数据迁移为 `project` |
| 聚合列表／创建 | `GET/POST /api/workspaces/<slug>/wiki/pages/` | `kind=all|wiki|project`、`archived=true|false`、`search`、`project_id`、`favorites=true`、`sort`（白名单 `±updated_at/±created_at/±name`），排序为 `-is_favorite` 优先再按所选键、`id` 兜底；`is_favorite` 由 `UserFavorite` 子查询 annotate；返回 `updated_by`／`updated_by_detail` |
| 单页资源 | `apps/api/plane/app/views/page/workspace.py`＋`urls/workspace_page.py` | `GET/PATCH/DELETE /pages/<page_id>/`、`/archive/`（POST 归档、DELETE 恢复）、`/lock/`、`/access/`、`/description/`（GET 二进制、PATCH 文档）、`/versions/`、`/versions/<pk>/`、`/duplicate/`；删除必须先归档 |
| 权限边界 | `workspace_pages()` 查询函数 | 仅 `page_kind="wiki"`＋`Q(owned_by)|Q(access=0)`；写操作要求 owner 或工作区管理员；`@allow_permission(level="WORKSPACE")` |
| 侧栏入口 | `packages/constants`、`sidebar-item`、`sidebar/helper` | `wiki` 项位于“首页”之后、“客户”之前，图标 `Wiki` |
| 列表页 | `/wiki/` | 全部／独立页面／项目页面／已归档四态页签＋搜索；工具条含“只看收藏”、项目筛选、按来源分组、排序（键＋升降序）；行复用 `ListItem`＋`BlockItemAction` 同款行尾簇 |
| 列表行 | `components/wiki/wiki-page-row.tsx`、`wiki-page-row-actions.tsx`、`wiki-tree.ts` | 左侧折叠箭头（有子页才出现）＋类型图标＋名称＋来源标识，右侧更新人头像、更新时间、状态徽标、收藏星、更多操作（在新标签页打开／复制链接／归档或恢复／删除）；每行都是 workspace page store 里的实例，因此右键菜单、收藏、归档确认弹窗与详情页同源 |
| 父子层级 | `buildWikiTreeRows` | 按 `parent` 组装层级，每级缩进 16px；父页不在当前结果集（被筛选或已归档）时该页按根节点展示；折叠状态为页面本地状态 |
| 分组 | `groupWikiPages` | 独立页面组在前，其余按项目标识分组排序；不分组时改为行内显示来源标识 |
| 收藏 | `FavoriteStar`＋`UserFavorite` | 收藏后行内星标即时翻转、列表重取后按收藏优先重排；`只看收藏` 走服务端 `favorites=true`；侧栏“收藏”项可打开独立页面（无项目时 `/slug/wiki/<id>/`，此前会拼出 `undefined/pages/...`） |
| 独立页详情 | `/wiki/<pageId>/` | 复用项目页面的 `PageRoot`＋`DocumentEditor`：标题、格式工具栏、代码块/表格/图片/附件、大纲、版本历史、全宽与固定工具栏；顶栏动作＝同步状态、锁定、复制链接、收藏、更多操作（创建副本／归档／删除／设为公开或私密／导出） |
| 工作区级 page store | `store/pages/workspace-page.ts`、`workspace-page.store.ts`、`EPageStoreType.WORKSPACE`、`RootStore.workspacePages` | `WorkspacePage` 继承 `BasePage`，只注入工作区级 service 与工作区权限；`getRedirectionLink` 指向 `/slug/wiki/<id>/`；编辑器全程只认 `storeType`，无项目分支 |
| 正文保存 | `WorkspacePageService.updateDescription` | 复用 `BasePage` 的 2 秒去抖 PATCH `/description/`，切页/卸载/关标签会 flush；图片上传走 `uploadEditorAsset` 的 workspace 分支（`projectId` 为空） |
| 新建独立页面 | 列表顶栏主按钮＋`CreateWikiPageDialog` | 标题＋可见范围（全部成员／仅自己）；创建成功跳详情并直接进入编辑器 |
| 归档语义 | 聚合接口＋单页资源 | 默认视图只返回未归档页面；`archived=true` 只返回已归档页面，对应 §6.5 第 2 条；归档后编辑器转只读、菜单出现“删除” |
| 客户页归类 | `CustomerOverviewEndpoint._pages_for_customer` | 页面 `type` 改为读 `page_kind`，不再用“有项目就算项目页”的推断 |

已知偏差（待后续迭代）：

1. **归档页签文案**：`empty` 空状态已区分“有筛选无结果”和“完全没有页面”，但未按四个页签分别定制措辞。
2. **移动页面不可用**：独立页面 `canCurrentUserMovePage` 固定为 `false`，“移动到项目”这一项不出现；跨来源迁移留到模板/移动能力迭代。
3. **列头缺失**：更新人/更新时间按列对齐但没有表头行，与项目页面列表保持一致（Plane 的页面列表本身不带列头）。
4. **归档即取消收藏**：沿用项目页行为，页面归档时会清掉它的收藏记录，恢复后需要重新收藏。

已修掉的缺陷（v1.8 补记）：归档/恢复/锁定/可见性写入后，若此前有详情请求仍在飞（页面详情开启 `revalidateOnFocus`），其响应会晚于写操作落地并把旧状态写回 store，表现为顶栏徽标与编辑器“只读/可编辑”与真实状态不一致、刷新才恢复。修法是在这四类操作成功后用 SWR 全局 `mutate` 以 `key.endsWith("_<pageId>")` 过滤定位页面详情并 `revalidate`，让最后一次读成为权威；实测在 400ms 内读取 DOM 即为正确状态（归档→只读＋徽标、恢复→可编辑＋无徽标、锁定→只读、解锁→可编辑），项目页与独立页共享同一修法。

已修掉的缺陷（v1.9 补记）：

1. **列表不随写操作更新**：列表数据由 SWR 独立持有，而行内归档/恢复/收藏只改 store 实例，归档后该行仍留在“全部”里、`已归档` 页签也不刷新。修法是在 `use-page-operations` 里增加 `revalidatePageLists`，对 `WIKI_PAGES` 前缀的 key 做 `revalidate`；实测行内归档后该行立即从列表消失（子页随之升级为根节点），从“已归档”恢复后该页签立即清空。
2. **收藏接口不接受无项目页面**：`get_favorite_entities("page", user, None)` 原来按项目成员校验，独立页面的收藏必然 500；工作区收藏列表也用 `~Q(entity_type="page")` 把无项目的页面收藏过滤掉。现改为按工作区成员＋页面可见性校验，并放开列表过滤；同时修正侧栏收藏项对无项目页面的跳转（原来会拼出 `/undefined/pages/...`）。
3. **序列化器字段陷阱**：`WikiPageSerializer` 直接把 `is_favorite` 写进 `fields`，DRF 会当成模型字段并要求存在，列表直接 500。改为显式 `serializers.BooleanField(read_only=True)` 读取 annotate 值。
4. **列表回写误伤正文**：列表行自带一份 `description_html` 快照，hydrate 已存在实例时若整体回写会覆盖正在编辑的正文。现在只回写列表级字段（名称、可见性、归档、锁定、图标、所属人、更新人、所属项目、收藏、更新时间），`page_kind`／`parent` 也刻意不回写（层级由列表原始行计算）。


## 7. 全局模板库方案

### 7.1 产品定位

模板库提升为工作区一级入口，不再仅作为设置项。模板用于减少项目、工作项和页面的重复配置。

### 7.2 页面结构

页面顶部包括：

- 标题与说明；
- “创建模板”下拉按钮（新建工作项模板 / 新建页面模板）。

页签包括：

- 全部；
- 工作项；
- 页面；
- 已归档（项目模板实现后再加“项目”页签）。

列表字段包括：

- 模板名称与图标；
- 模板类型；
- 模板说明；
- 更新人和更新时间；
- 使用按钮；
- 编辑、复制、归档和删除等操作。

**页面内不设搜索框**：模板与其他实体一样由顶部命令搜索（⌘K）统一检索，口径见 §9.5。

### 7.3 权限建议

| 操作 | 权限 |
| --- | --- |
| 浏览模板 | 工作区成员 |
| 使用模板 | 具有目标对象创建权限的成员 |
| 创建、编辑、删除模板 | 工作区管理员 |
| 使用工作项模板 | 目标项目内具有工作项创建权限 |
| 使用页面模板 | 目标 Wiki 或项目内具有页面创建权限 |
| 使用项目模板 | 具有项目创建权限 |

### 7.4 数据模型建议

新增 `WorkspaceTemplate`，主要字段包括：

- `workspace`
- `template_type`：`work_item | page | project`
- `name`
- `description`
- `icon`
- `payload`
- `created_by` / `updated_by`
- `sort_order`
- 归档与审计字段

`payload` 使用结构化 JSON，但必须经过服务端校验，不允许直接写入任意数据库字段。

### 7.5 第一批使用闭环

#### 工作项模板

- 在模板库创建工作项模板；
- 在新建工作项弹窗中选择模板；
- 自动带入标题、描述、优先级等允许字段；
- 用户可在提交前继续修改。

#### 页面模板

- 在模板库创建页面模板；
- 新建独立 Wiki 或项目页面时选择模板；
- 自动带入页面标题和正文结构；
- 页面创建后仍使用现有编辑器。

### 7.6 项目模板后续闭环

- 从模板创建项目；
- 将现有项目保存为模板；
- 可包含项目描述、功能开关、状态、标签和初始页面；
- 状态、标签等项目内引用按名称重新映射；
- 不直接复用源项目内部 ID；
- 无法映射的内容必须在创建预览中提示。

### 7.7 P0-3 落地状态（v1.11）

**后端**

| 项 | 落地内容 |
| --- | --- |
| 模型 | `WorkspaceTemplate`（`workspace`／`template_type`／`name`／`description`／`logo_props`／`payload`／`sort_order`／`archived_at`／审计字段），表名 `workspace_templates`，迁移 `0130_workspace_template` |
| 类型放行 | `TEMPLATE_TYPES_ENABLED = {work_item, page}`；`project` 显式拒绝并返回 “Project templates are not available yet”，避免半成品数据入库 |
| payload 校验 | 写入序列化器按类型白名单裁剪：`work_item` → `name`／`description_html`／`priority`；`page` → `name`／`description_html`；`priority` 仅接受 `urgent/high/medium/low/none` |
| 接口 | `GET/POST /api/workspaces/<slug>/templates/`、`GET/PATCH/DELETE .../<id>/`、`POST .../<id>/duplicate/`（可传 `name`）、`POST .../<id>/archive/`（切换 `archived_at`，即归档/恢复） |
| 权限 | 读：ADMIN／MEMBER／GUEST；写（建/改/删/复制/归档）：仅 ADMIN |
| 搜索 | 新增 `filter_templates` 并注册 `template` 实体（按名称/描述模糊、只返回未归档），模板与其他实体同源于命令搜索 |
| 建页带正文 | `WorkspaceWikiPageEndpoint.post` 支持可选 `description_html`，供页面模板带入正文 |

**前端**

- 工作区一级入口「模板库」：侧边栏导航（`sidebar.templates`）＋路由 `/<slug>/templates/`，页签 全部／工作项／页面／已归档，行复用共享 `ListItem`。
- 行尾操作菜单：编辑／复制／归档（已归档行显示“恢复”）／删除，仅管理员可见；页面模板行另带「使用模板」直接建页并跳转。
- **使用闭环已打通（§7.5 全部可操作）**：
  - 工作项：新建工作项弹窗 → 属性卡首行「模板」→ 选模板后自动带入标题、正文、优先级，可继续修改后提交；
  - 页面：新建 Wiki 页面弹窗 → 「模板」→ 自动带入标题与正文结构；模板库行内「使用模板」同样一键建页。
- 模板选择器抽为共享组件 `components/template/template-picker.tsx`，与模板库共用 SWR 缓存键，两个弹窗都不重复请求。
- i18n 复用上游 `templates` 命名空间（`settings.*`／`dropdown.*`／`empty_state.*`／`toasts.*`），只新增 `templates.list.*` 21 个键，未改动上游已有键。

### 7.8 项目模板落地状态（v1.13）

§7.6 的五条闭环全部落地（`TEMPLATE_TYPES_ENABLED` 放行 `project`）。

**后端**

| 项 | 实现位置 | 说明 |
| --- | --- | --- |
| 类型放行 | `db/models/template.py` | `TEMPLATE_TYPES_ENABLED` 增加 `project`；`project` 不再是“暂不可用”的显式拒绝分支 |
| payload 白名单 | `app/serializers/template.py` → `clean_project_payload` | 只收 `description`／`features`／`states`／`labels`／`pages`；上限 30 状态、30 标签、20 页面；状态 `group` 限于上游 6 种、颜色必须 `#RRGGBB`；页面 HTML ≤20000 字符 |
| 保存为模板 | `POST .../templates/save-from-project/` | 按值快照，不存源项目 ID：描述、`PROJECT_FEATURE_KEYS` 七个开关、按 `sequence` 排好的状态、标签、项目页面 |
| 从模板建项目 | `POST .../templates/<id>/create-project/` | `ProjectSerializer` 建项目 → `ensure_default_calendar` → 建 ADMIN 成员 → 建 `DEFAULT_STATES` → 覆盖功能开关 → 按名称补齐模板状态（同名跳过，`sequence` 从 70000 步进 500）→ 建标签（去重）→ 建 `Page(page_kind="project")`＋`ProjectPage` |
| 结果报告 | 同上返回 `{project, applied, skipped}` | `applied` 报“已创建 N 个状态／标签／页面”，`skipped` 列出同名已存在的状态；不静默丢数据 |

**前端**

- 模板库工具条「创建模板」下拉新增「从项目创建模板」→ `components/template/save-project-template-dialog.tsx`（选来源项目＋命名，校验重名）。
- 模板「项目」页签：`TemplateRow` 增加项目分支，显示“项目”类型徽标与「使用模板」按钮。
- 「使用模板」→ `components/template/project-from-template-dialog.tsx`（项目名称／标识＋结果页），结果页列出 applied／skipped，点「继续」跳新项目概览。
- i18n 新增 `templates.list.tabs.project`、`templates.save_from_project.*`、`templates.create_project.*` 等键，22 语言齐平。

**实测（工作区 111）**：项目 2222 → 保存为「IoT 硬件项目标准模板」→ 用它建「M071 复刻验证」（标识 M071T）→ 结果页显示“已创建 0 个状态、0 个标签、1 个页面；已跳过（同名已存在）Backlog、Todo、In Progress、Done、Cancelled”→ 继续跳到新项目概览，标题正确。验证后测试项目已删除，模板保留作示例数据。

> 口径说明：与 `DEFAULT_STATES` 同名的模板状态一律跳过（默认状态已覆盖同一语义），这是“按名称映射、不覆盖已有状态”的直接结果；若后续需要“模板状态优先”，应在 `create_project` 增加显式开关，而不是改成覆盖式写入。

- 项目模板在 v1.13 补齐（§7.8），P0 阶段的“暂不暴露”限制已解除。

## 8. AI 入口方案

### 8.1 第一阶段范围

仅实现：

- 侧边栏 AI 入口；
- `/ai-chat/` 页面；
- 统一标题、图标和“功能规划中”说明；
- 与现有编辑器 AI 能力保持边界清晰。

### 8.2 暂不实现

- 聊天输入框和对话记录；
- 技能；
- 用量；
- 分析；
- 记忆；
- AI 激活、套餐或付费引导。

第一阶段不得展示看似可用但没有实际能力的控件。

### 8.3 落地状态（v1.12）

| 项 | 实现 |
| --- | --- |
| 侧栏入口 | 复用上游已有的 `pi_chat` 定义（`sidebar-item.tsx` 的 `staticItems` 白名单、`user-menu.tsx` 的菜单项、i18n `sidebar.pi_chat` 均已存在）：在 `packages/constants/src/workspace.ts` 补 `WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS.pi_chat`（`href: /pi-chat/`，ADMIN/MEMBER/GUEST 可见）并加入 `..._LINKS`，位置在「模板库」之后；图标在 `sidebar/helper.tsx` 补 `case "pi_chat"` → `PiChatLogo`（`size-4`） |
| 路由 | `app/routes/core.ts` 登记 `layout("./(all)/[workspaceSlug]/(projects)/pi-chat/layout.tsx")` + `route(":workspaceSlug/pi-chat")`；页面与其它工作区页同构：`AppHeader`（面包屑“AI 聊天”＋图标）＋`ContentWrapper` |
| 页面 | `EmptyStateDetailed`（`align="center"`）渲染 `PiChatLogo` 64px＋标题＋一句话说明；**没有输入框、没有历史、没有付费引导**，全页 0 个可交互控件 |
| 文案 | 只新增 `common.ai_placeholder_description`（en／zh-CN／zh-TW 人工撰写，其余语言取英文），`generate:types` 报 4 217 键 |
| 边界 | 与编辑器内既有 AI 能力（描述生成、编辑器 AI 菜单）保持分离：本页不调用任何 AI 接口，也不需要 LLM 配置 |

实测（工作区 111）：`/111/pi-chat/` 正常渲染，面包屑与页面标题均为「AI 聊天」，侧栏两项实例（主栏与预览栏）均带 `aria-current="page"`，`PageHead` 标题同步。

## 9. 项目概览方案

### 9.1 页面布局

桌面端采用“主内容 + 右侧属性栏”，窄屏自动上下堆叠。

#### 主内容

1. 项目封面、图标、标识、名称和描述。
2. 状态卡片：
   - 本周完成；
   - 本周新增；
   - 未完成工作；
   - 逾期工作；
   - 活动周期。
3. 需要关注：
   - 已阻塞工作项；
   - 已逾期工作项；
   - 高优先级且无负责人工作项；
   - 14 天以上未更新的未完成工作项。
4. 最近活动：第一阶段聚合现有项目内工作项活动。

#### 右侧属性栏

- 项目负责人；
- 项目成员；
- 开始日期和目标日期；
- 工作项、周期、模块、视图、页面和日历数量；
- 创建人、创建时间和更新时间。

所有计数均应可点击并跳转到对应列表。

### 9.2 第一阶段边界

- 概览数据必须来自真实项目、工作项、周期、模块和页面数据。
- 暂不显示未实现的 Milestones 页签。
- 暂不显示没有数据模型支撑的项目健康度和“发布更新”。
- 暂不放置不可用的自定义布局按钮。

### 9.3 后续增强

1. 新增 `ProjectUpdate`，支持项目健康度、进展说明和发布时间。
2. 增加项目链接和附件。
3. 增加 Milestones，并在概览顶部启用对应页签。
4. 支持概览卡片显示、隐藏和排序。

### 9.4 落地状态（v1.10）

已落地并通过本地实测：

| 能力 | 实现位置 | 说明 |
| --- | --- | --- |
| 聚合接口 | `apps/api/plane/app/views/project/overview.py`、`urls/project.py` | `GET /api/workspaces/<slug>/projects/<project_id>/overview/`，一次请求返回 `project`／`counts`／`week`／`active_cycle`／`attention`／`activity`／`members`；实测 28 条 SQL、首次 4.8s（进程冷启动）、之后 60~72ms，避免瀑布式调用 |
| 状态计数 | `week` 字段 | 本周完成＝`completed_at` 落在本周一之后；本周新增＝`created_at`；未完成＝排除 completed/cancelled；逾期＝未完成且 `target_date < 今天`；周边界按 `timezone.localtime` 计算 |
| 活动周期 | `active_cycle` 字段 | 取 `start_date__date__lte=今天` 且 `end_date__date__gte=今天` 的周期（按 `start_date` 倒序取第一条）；无则显示“今天没有进行中的周期”。用 `__date` 查询避免把 naive datetime 交给 tz-aware 字段（首版直接比较会刷 RuntimeWarning） |
| 需要关注 | `attention` 数组 | 固定顺序 `blocked / overdue / unassigned_high / stale`，每桶 `{key, count, items[≤5]}`；跨桶去重（先命中先归属，避免同一工作项在多个桶里重复）；`stale`＝未完成且 14 天未更新；四桶全为 0 时整块改为一句空状态，不渲染空表 |
| 最近活动 | `activity` 数组 | 取项目内 `IssueActivity`（`issue` 非空）最近 20 条，含 actor 名称/头像、verb、field、新旧值；前端把 `verb` 映射为“创建了/更新了”，`field` 用 `common.*`／`start_date`／`target_date` 现有键翻译，未知字段不显示字段名 |
| 页面外壳 | `[projectId]/overview/layout.tsx`＋`header.tsx`＋`page.tsx`、路由 `app/routes/core.ts` | 与日历页同构：`AppHeader`（面包屑“项目 › 概览”）＋`ContentWrapper`＋`Outlet`；路由为 `:workspaceSlug/projects/:projectId/overview` |
| 主内容分区 | `components/project/overview/{status,attention,activity}.tsx` | 顺序 状态 → 需要关注 → 最近活动（第一阶段把 §9.1 的“最新动态”并入“最近活动”，不额外造无数据支撑的区块）；区块间距 12px，区块标题 14px/500 |
| 右侧属性栏 | `components/project/overview/properties.tsx` | 负责人、成员（头像簇＋人数）、项目周期、工作项/周期/模块/视图/页面/日历计数（全部是指向对应列表的链接）、创建者/创建时间/更新时间；行高 32px，标签 12px |
| 项目周期兜底 | 接口 `span` 聚合 | `Project` 本身没有起止日期，取工作项 `Min(start_date)` 与 `Max(target_date)`；两者都没有时显示“—” |
| 导航入口 | `apps/web/components/workspace/sidebar/project-navigation.tsx` | 新增 `overview` 项，`sortOrder=0`（排在“工作项”之前），图标 `OverviewOutline`，权限与工作项一致（管理员/成员/访客）；当前页 `aria-current="page"` |
| 文案 | `packages/i18n/src/locales/*/project.json`、`navigation.json` | 新增 `project_overview.*`（20 键）与 `sidebar.overview`，22 语言齐平，`sync:check` 通过（4 193 键） |

实测口径（1440 视口，用 DOM 几何取值，非目测）：

| 元素 | 目标 | 实测 |
| --- | --- | --- |
| 页面标题 | 24px/600 | 24px/600，行高 28.8px，高度 29px |
| 区块标题 | 14px/500 | 14px/500 |
| 主内容列宽 | 713px | 713px |
| 右侧属性栏 | 296px | 296px（右对齐，等同线上 x=1096~1392 的贴右布局） |
| 属性行高 | 32px | 32px |
| 页面左内边距 | 40px | 40px（`px-10`） |

两条落地纠正（已写回附录 B.6）：

1. **本仓库没有 `text-sm`／`text-xl`／`text-2xl` 工具类**：构建产物里只有 propel 语义字号（`text-body-*`／`text-caption-*`／`text-h2~h6-*`／`text-11`／`text-13`／`text-40`）。首版按 B.6 规则写字号后，浏览器实测页面标题退回 16px、区块标题退回 16px。现统一改为 `text-h3-semibold`（24px/600）、`text-body-sm-medium`（14px/500）、`text-h5-semibold`（18px/600，计数卡数值）；顺带修掉客户详情页同一处失效写法（`text-xl` → `text-h4-semibold`／`text-h5-semibold`）。
2. **`common.lead`／`common.target_date`／`common.start_date` 不存在**：`common.json` 里这三个键在根层（`t("lead")`、`t("target_date")`），嵌套的 `common` 块里没有它们，按 `common.lead` 取会原样吐出键名。现改为按既有页面同样的调用方式（`t("lead")`、`t("start_date")`、`t("target_date")`）。

第一阶段已知留白（与 §9.2 边界一致）：不显示 Milestones 页签、不显示项目健康度与“发布更新”、无自定义布局按钮；活动时间显示沿用全局 `calculateTimeAgo`（当前界面语言下为英文相对时间，属全局既有行为）。

### 9.5 全局搜索口径（v1.11）

**原则：搜索只有一处，就是顶部命令搜索（⌘K）；页面内不再重复放搜索框。**

- Wiki 列表、客户列表、模板库三处都去掉了本地搜索框，工具条只保留各自的筛选／分组／排序／收藏，避免同一份数据出现两套检索行为。
- 命令面板走 `WorkspaceService.searchWorkspace` → `GET /api/workspaces/<slug>/search/` → `GlobalSearchEndpoint`，按 `MODELS_MAPPER` 全量检索；前端在 `components/power-k/ui/modal/search-results-map.tsx` 增加 `template` 分组（跳 `/<slug>/templates/`）。
- 后端两处实质修正：
  1. `filter_pages` 原先强制项目成员内连接，导致无项目的独立 Wiki 页（`page_kind="wiki"`）永远搜不到 → 改为「独立 Wiki 页」或「项目 + 组成员」；
  2. 客户此前没有搜索通道 → 新增 `filter_customers`；模板新增 `filter_templates`（只返回未归档）。
- 实测（工作区 111）：`星海` → 「客户」组；`知识库` → 「页面」组；`接口` → 接口规范草案；`复现` → 「模板」组。

### 9.6 项目更新／链接／附件落地（v1.13）

§9.3 的第 1、2 条增强已落地，概览左列顺序变为：状态 → 项目更新 → 需要关注 → 最近活动 → 项目链接 → 附件。

**项目更新与健康度**

| 项 | 实现位置 | 说明 |
| --- | --- | --- |
| 模型 | `db/models/project.py` → `ProjectUpdate`／`ProjectUpdateHealth` | `title`／`description_html`／`health`（`on_track`／`at_risk`／`off_track`／`no_update`），表 `project_updates`；迁移 `0131_project_updates_and_links.py` |
| 接口 | `app/views/project/updates.py` | `GET/POST .../updates/`、`PATCH/DELETE .../updates/<id>/`；读 ADMIN／MEMBER／GUEST，写 ADMIN／MEMBER |
| 概览聚合 | `app/views/project/overview.py` | 响应追加 `updates: {health, health_updated_at, total, items[:3]}`；健康度取最新一条，无更新时 `no_update` |
| 前端 | `components/project/overview/updates.tsx` | 区块标题右侧显示健康度徽标（`text-success-primary`／`text-warning-primary`／`text-danger-primary`），行显示摘要／发布人／日期／编辑；发布与编辑共用一个弹窗 |

**项目链接**

| 项 | 实现位置 | 说明 |
| --- | --- | --- |
| 模型 | `ProjectLink`（`title`／`url`／`sort_order`，表 `project_links`） | 同一迁移创建 |
| 接口 | `ProjectLinksEndpoint`／`ProjectLinkDetailEndpoint` | `GET/POST .../links/`、`PATCH/DELETE .../links/<id>/`；概览响应带 `links` |
| 前端 | `components/project/overview/links.tsx` | 新增弹窗校验 `http(s)`，行显示标题＋域名＋移除 |

**附件（v1.13 新增）**

| 项 | 实现位置 | 说明 |
| --- | --- | --- |
| 资产类型 | `FileAsset.EntityTypeContext.PROJECT_ATTACHMENT` | 复用既有 `FileAsset` 表，不新建模型、不加迁移 |
| 上传 | `POST .../projects/<id>/attachments/`（multipart） | 服务端用本地存储后端落盘（`LocalStorage.upload_file`），一次请求完成“存文件＋记记录”，不走浏览器直传 |
| 列表 | 同 URL `GET` | 返回 `id/name/size/type/created_at/created_by/download_url`，按创建时间倒序取 50 条 |
| 删除 | `DELETE .../attachments/<id>/` | 行置软删、磁盘文件同步删除，避免残留占用 |
| 下载 | 复用 `ProjectAssetDownloadEndpoint` | 重新校验项目成员身份后返回短时签名链接，`content-disposition=attachment` |
| 类型白名单 | `app/views/project/attachments.py` | `pdf/doc/docx/xls/xlsx/ppt/pptx/csv/txt/md/json/zip/rar/7z` ＋ 常见图片；大小受 `FILE_SIZE_LIMIT`（5MB）约束 |
| 前端 | `components/project/overview/attachments.tsx` | 「添加附件」触发隐藏 file input（`tab.upload` 可直接驱动），行显示名称／大小／上传人／移除；`canEdit` 由 `allowPermissions(ADMIN|MEMBER, PROJECT)` 决定，访客只读 |

**实测（工作区 111）**：发布「第 49 周进展：AOI 参数复测中」＋健康度“有风险”→ 区块顶部出现“有风险”徽标；添加链接「AOI 参数对照表 → https://example.com/aoi-params」→ 行显示域名；上传 `M071-AOI-复核报告.txt` → 列表出现 151 B 行，点「移除」出现「附件已移除」且行消失；下载经 302 → `/api/assets/local-download/` 返回 200 与正确 `text/plain`。


## 10. 其他功能差异与规划

| 功能 | 当前情况 | 建议优先级 | 处理建议 |
| --- | --- | --- | --- |
| Intake | 后端模型、API 和部分 service 已有，缺完整前端入口 | P1 | 优先复用后端，补页面路由、列表、详情和项目导航 |
| 项目更新与健康度 | 无完整模型和界面 | P1 | 作为项目概览增强，新增 `ProjectUpdate` |
| 项目模板 | 无模板模型 | P1 | 在全局模板库基础上扩展 |
| 工时 / Time tracking | 只有项目功能开关，无模型与统计 | 不做（§3.2） | 属于多人统计口径（人×项目×时间段），个人版不建；开关保持原样、不接功能 |
| Milestones | 无完整模型与页面 | P2（已完成，§11.7.1） | 独立项目页＋工作项字段，概览页签未启用 |
| Releases / 发布 | 项目导航和模型均缺失 | P2（已完成，§11.7.1） | 独立设计，不与模块混用 |
| 工作区导入 | 仅项目级 CSV／JSON 导入，无工作区入口 | P2（已完成，§11.7.2） | `/settings/imports` 聚合历史，导入仍落在项目内 |
| MS Project 导出 | 已有 CSV／JSON／XLSX 通用导出，无 MS Project 专用格式 | P3（已评估、待实施） | 新增 MSPDI XML 单方向导出，映射任务、大纲、资源、日历与依赖，见 §21 |
| 甘特前后置关系 | 后端关系模型/API 与前端开关骨架已有，缺连线、拖拽和级联 | P3（已评估、待实施） | 统一项目／阶段／工作项行模型，支持 FS／SS／FF＋Lag，见 §23 |
| 通用自定义字段 | 无工作区字段定义、项目启用和工作项值模型 | P3（已设计、待实施） | 工作区定义、项目启用、详情／列表／甘特动态控件及导出，见 §22 |
| Wiki 页面标签 | 无工作区级页面标签 | P0-1（已完成，§11.7.2） | 复用 `Label(project=null)`＋`PageLabel`，设置页 `/settings/page-labels` |
| Teamspaces | 无完整实现 | P2 | 先完成跨项目权限方案 |
| Initiatives / 计划 | 无完整实现 | P2 | 作为跨项目计划能力独立建设 |
| Customers / 客户 | 无完整实现 | P0 | 不做 CRM 台账：按 §19 建为“客户维度聚合视图”，客户下挂项目、页面、Wiki 与工作项统计 |
| 工作空间治理 | 当前设置中无对应能力 | P2 | 按实际管理需求裁剪 |
| 全局搜索、最近访问 | 已有基础能力 | 随核心功能迭代 | Wiki 上线后纳入新页面类型 |
| 首页小部件 | 已有基础能力 | P2 | 后续评估是否增加 Wiki、模板等组件 |

> v1.3 补充：本表为规划期的粗粒度判断。经线上逐项实测后，实际缺口大于本表所列（工作区级设置 17 项中缺 13 项，项目级导航缺 3 项，甘特缺父子层级），完整清单与优先级修正见[附录 C](#20-附录-c进阶版差异全量核查实测)。

> v1.13 更新：本表中标记 P1 的 Intake、项目更新与健康度、项目模板已全部交付（分别见 §11.6、§9.6、§7.8），项目链接与附件一并落地（§9.6）；工作日志／Time tracking、Milestones、Releases 仍留在 P2。

> v1.14 更新：Milestones 与 Releases 已落地为独立项目页＋工作项侧栏维度（§11.7.1）。概览页签（“概览/里程碑/发布”）本轮**未启用**，因为项目导航已提供同等入口，避免双重导航；如后续需要在概览内切换，再按 §9.3 补页签条。工时／Time tracking 与工作日志属多人口径，已在 §3.2 明确排除，P2 不再保留条目。

> v1.15 更新：本表剩下的三项（工作区导入、Wiki 页面标签、集成入口）已全部交付，见 §11.7.2；原 P2「导入」与「集成入口补齐」两条从待办移除。

> v1.16 更新：新增 MS Project XML 导出与甘特前后置关系两条 P3 规划。两者已完成源码核查和方案评估，但均未实施、未验收，不计入 v1.15 已完成功能。

## 11. 分阶段实施计划

本章的执行细节与开工门槛见[附录 A](#17-附录-a执行前置条件)：P0-1 至 P0-3 必须先完成 A.1、A.2、A.6，其余前置项随阶段落地。客户维度聚合视图作为独立 P0 线与 P0-2 并行推进，实施顺序见 §19.8。

### 11.1 P0-0：统一应用壳层与导航

工作内容：

- 增加 Wiki、模板库和 AI 一级导航；
- 增加项目概览导航；
- 建立新增路由；
- 统一页面标题、操作区、页签和空状态；
- 完成新增 i18n key 和 22 语言同步。

交付结果：

- 所有新入口位于现有侧边栏；
- 不增加新的产品栏；
- 路由、选中态、权限和移动端行为正常。

### 11.2 P0-1：统一 Wiki

工作内容：

- 增加页面类型和迁移；
- 新增工作区级页面 API；
- 实现独立 Wiki 页面创建和编辑；
- 实现全部、独立 Wiki、项目页面和已归档视图；
- 实现归档项目和归档页面徽标；
- 列表只保留筛选、分组、排序与收藏，检索统一走顶部命令搜索（§9.5）。

交付结果：

- 独立 Wiki 与项目页面同时可见；
- 项目归档后页面不消失；
- 项目页面原有链接与编辑器保持可用。

### 11.3 P0-2：项目概览基础版

工作内容：

- 新增概览页面和项目导航；
- 实现项目头部、状态、风险和活动；
- 实现右侧属性栏和对象计数；
- 所有计数接入真实跳转。

交付结果：

- 概览不存在虚假数据；
- 不支持的功能不显示入口；
- 归档项目以只读方式展示概览。

### 11.4 P0-3：全局模板库基础版

工作内容：

- 新增模板模型、迁移、API 和权限；
- 实现模板库列表、创建、编辑、复制、归档和删除（不设本地搜索，检索走命令搜索）；
- 完成工作项模板使用闭环；
- 完成页面模板使用闭环。

交付结果：

- 工作项和页面模板可真正用于新建内容；
- 项目模板未完成前不显示不可用创建入口。

落地情况见 §7.7。

### 11.5 P0-4：AI 占位入口

工作内容：

- 实现 AI 页面和规划说明；
- 不添加虚假聊天或管理功能。

落地情况见 §8.3。

### 11.6 P1：近期增强（v1.13 全部落地）

建议顺序与实际完成情况：

| # | 项 | 状态 | 关键交付 |
| --- | --- | --- | --- |
| 1 | Intake 前端补齐 | 已完成 | 项目导航「收件箱」＋路由 `/<slug>/projects/<id>/intakes/`；三页签（未处理／已处理／全部）、新建收件箱工作项、接受／拒绝；后端 `ensure_default_intake`（get-or-create `name="Intake", is_default=True`）修掉首次进入时列表 404／创建 400 |
| 2 | 项目模板 | 已完成 | 从项目保存为模板、从模板建项目（applied／skipped 报告），见 §7.8 |
| 3 | 项目更新与健康度 | 已完成 | `ProjectUpdate` ＋ 概览健康度徽标＋发布／编辑／删除，见 §9.6 |
| 4 | 项目链接和附件 | 已完成 | `ProjectLink` ＋ `FileAsset(PROJECT_ATTACHMENT)` 服务端直存，支持 PDF／Office／压缩包，见 §9.6 |
| 5 | Wiki 收藏、集合和回收站 | 已完成 | 「集合」＝收藏夹文件夹（`UserFavorite.is_folder/parent`），Wiki 行内「加入收藏夹」；「回收站」＝Wiki「已归档」页签，行内恢复／删除 |
| 6 | 全局搜索与最近访问增强 | 已完成 | 命令面板空查询时显示「最近访问」（最多 8 条，`UserRecentVisit`）；工作项跳 `/browse/<项目标识>-<序号>`，页面跳 `/wiki/<id>`，项目跳 `/projects/<id>/overview` |

一期口径说明（与 §12 权限原则一致）：

1. 收藏夹不是新模型：一个收藏夹就是 `is_folder=true` 的 `UserFavorite`，Wiki 页加入收藏夹 = 新建一条 `entity_type="page"` 且带 `parent` 的收藏记录，侧栏收藏区因此自动出现同一棵树，不需要二次同步。
2. 项目页收藏必须带 `project_id`（服务端按“项目内页面”校验可见性）；工作区级页面不带，走“工作区成员 + 公开／本人”校验。缺 `project_id` 会被判为不可见并返回 404。
3. 回收站沿用归档语义：归档页只读、可恢复、可删除，不做“先删后进回收站”的两段式（与 §12.2 一致）。

### 11.7 P2：独立进阶能力

分别立项：

- Milestones（v1.14 已落地，见下）；
- Releases（v1.14 已落地，见下）；
- 工作区导入（v1.15 已落地，见 §11.7.2）；
- Wiki 页面标签（v1.15 已落地，见 §11.7.2）；
- Teamspaces；
- Initiatives；
- Customers；
- 工作空间治理；
- AI 具体功能规划。

工时（Time tracking）与工作日志已按 §3.2 排除，不再列为 P2 条目：两者的价值都建立在多人统计（人员×项目×时间段）上，个人版用「项目更新（周报式进展）＋工作项活动流＋命令面板最近访问」覆盖留痕与回看。

#### 11.7.1 里程碑与发布落地口径（v1.14）

原则：二者都是“工作项的一个维度”，不是第二套工作项列表；工作项侧挂载点只有一个，进度由工作项完成情况实时派生，不落库冗余计数。

| 维度 | 里程碑 | 发布 |
| --- | --- | --- |
| 定位 | 带日期的交付检查点（比周期更粗） | 可交付版本（固件/包装/量产批次） |
| 状态 | `backlog`／`planned`／`in_progress`／`completed`／`cancelled`，新建默认 `planned` | `unreleased`／`released`，标记发布时后端派生 `released_at` |
| 工作项关联 | `Issue.milestone`（`SET_NULL`），跨项目挂载服务端拒绝 | `Issue.release`（`SET_NULL`），同上 |
| 进度 | `completed_issues`／`total_issues`，排除已归档工作项 | 同左 |
| 读取 | ADMIN／MEMBER／GUEST | 同左 |
| 写入 | ADMIN／MEMBER | 同左 |
| 页面 | 名称、目标日期、状态、进度条、逾期标记、编辑/删除、菜单「标记为进行中/已完成」 | 名称、目标日期、状态、进度条、发布日期、编辑/删除、菜单「标记为已发布/退回未发布」 |
| 侧栏 | 工作项「项目结构」分组：里程碑、发布两个选择器（含「未设置」） | 同左 |

接口与字段：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET／POST | `/workspaces/<slug>/projects/<id>/milestones/` | 列表（带进度）／新建 |
| PATCH／DELETE | `.../milestones/<milestone_id>/` | 改状态/名称/日期／软删（工作项保留，仅解绑） |
| GET／POST | `/workspaces/<slug>/projects/<id>/releases/` | 列表（带进度）／新建 |
| PATCH／DELETE | `.../releases/<release_id>/` | 改状态（含 `released_at` 派生）／软删 |

工作项写入：`POST/PATCH /issues/` 与 `/issues/<id>/` 接受 `milestone_id`、`release_id`；两者必须属于同一项目，否则 400（防跨项目 IDOR）。

已知边界：里程碑/发布本身不做排序拖拽（`sort_order` 已留字段）；发布未做多版本对比；工作日志/工时按 §3.2 排除，不在本批也不在后续清单。

#### 11.7.2 工作区导入与 Wiki 页面标签落地口径（v1.15）

**一、工作区级导入**

原则：导入动作仍发生在**项目内**（工作项必须落到某个项目），工作区设置只做“聚合历史 + 起导入”，不新增一套跨项目导入通道。

| 层 | 实现 |
| --- | --- |
| 后端 | 新增 `WorkspaceImporterListEndpoint`：`GET /workspaces/<slug>/imports/`，ADMIN／MEMBER，按工作区过滤、排除软删、按创建时间倒序取 100 条，`select_related(initiated_by, project, workspace)`；项目级 `validate/`、`run/`、`list/`、`<pk>/` 四个端点不动 |
| 服务 | `ImporterService.listWorkspaceImports()`；同时把 `validateFile`／`runImport` 统一解包 `response.data`（此前直接返回 AxiosResponse，校验预览会读到 `undefined.length`） |
| 共享组件 | `components/importer/import-panel.tsx`：`ImportIssuesPanel`（隐藏 file input → 校验 → 预览 → 导入，toast 走 `setToast`）与 `ImportHistory`（状态色 completed／failed、日期 `MMM dd, yyyy HH:mm`、可选项目列） |
| 页面 | 工作区 `/settings/imports`：可用源列表（CSV／JSON 可用，GitHub／Jira 明确“不可用”并说明“本实例未开放远程导入”）＋目标项目选择＋导入面板＋全工作区历史；项目 `/settings/projects/<id>/imports` 整页重写为同一组件，并在项目设置「执行」组补「导入」入口 |
| 权限 | 读 ADMIN／MEMBER；写沿用项目级导入校验（项目成员） |

**二、Wiki 页面标签**

原则：不新建模型。复用既有 `Label`（`project=null` 即工作区级，已有 `unique_name_when_project_null_and_not_deleted` 约束）与 `PageLabel` 关联表；标签是分类/筛选维度，不参与页面权限判断。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET／POST | `/workspaces/<slug>/page-labels/` | 列表（读 ADMIN／MEMBER／GUEST）／新建（写 ADMIN／MEMBER，名称非空、`#RRGGBB` 配色、工作区级重名返回 `LABEL_NAME_ALREADY_EXISTS`） |
| PATCH／DELETE | `.../page-labels/<pk>/` | 改名/改色/改描述；删除先清 `PageLabel` 再删标签（页面正文不动） |
| POST | `.../pages/<page_id>/labels/` | body `{label_ids: []}`，先删后 `bulk_create(ignore_conflicts=True)`，返回 `{label_ids}`；标签必须同工作区且 `project=null` |

列表与序列化：`WikiPageSerializer` 增 `label_ids`／`label_details`（id／name／color），Wiki 列表预取 `labels` 并支持 `?label_id=` 过滤。

前端：设置页 `/settings/page-labels`（列表＋新建/编辑弹窗＋删除确认）；Wiki 工具条新增「标签」单选筛选（选中项以圆点＋名称回显）；行标题右侧渲染最多 2 个标签 chip；行内新增「标签」菜单（多选即时落库并重校验列表，末尾「管理标签」跳设置页）。

**三、集成入口常量对齐**

`/settings/integrations` 页面本来就在，但 `WORKSPACE_SETTINGS` 没有 `integrations` 项，导致设置布局按访问键查不到权限而渲染「没有权限」。本次补 `integrations`（ADMIN，href `/settings/integrations`，归入「功能」组，图标 `IntegrationsOutline`），并把该页从裸 `<section>` 改为 `SettingsContentWrapper` ＋ 面包屑 header ＋ `SettingsHeading`，与其余设置页一致。

**四、路径口径修正**

设置布局的访问键取路径前两段（`/settings/<segment>`），因此页面标签设置最终落在 `/settings/page-labels`（而非原计划的三段式 `/settings/wiki/page-labels`），否则布局会把三段路径判成未登记访问键并拒绝访问；`/settings/wiki`（Wiki 常规设置）本轮仍未建，属后续项。

### 11.8 P3：计划协同与 MS Project 互操作（v1.19 路线已纠正，规则验证完成）

本批不改个人版边界，不引入工时／工作日志，也不建设通用 CRM 或团队空间。**保留 Plane 现有 React／MobX 甘特及其技术栈**，新增无界面排期服务和计划命令 API；不以 DHTMLX、Bryntum 或其他 UI 组件替换现有甘特。

| 步骤 | 范围 | 状态 | 关键交付 |
| --- | --- | --- | --- |
| P3-a | 字段、阶段与计划依赖基础 | 待实施 | 通用自定义字段；Cycle 业务语义转阶段；新增 `IssueScheduleDependency`、自动／手动计划模式和计划版本；不改写 `Issue.parent_id`，不占用现有 `IssueRelation` |
| P3-e | MPXJ 规则验证与独立排期服务 | **规则验证完成；服务化待实施** | MPXJ 16.10.0 的 42 项功能断言已通过；下一步建设无状态 Java 服务、Plan Snapshot／Result 契约、Django 适配器及 MS Project Desktop 原生对照 |
| P3-b | 现有甘特左栏、连线与拖拽增强 | 待实施 | 沿用 `GanttChartRoot`、`BaseGanttRoot`、MobX 和现有条形图；补统一行注册表、可配置列、关系端口、SVG 连线、表达式与 Lag 编辑，不引入第二套甘特状态 |
| P3-c | 自动／手动排期与变化集提交 | 待实施 | `dry_run` 预览、确认后单事务提交、乐观锁、成环与权限校验、活动记录和撤销；自动任务允许全量 CPM 重算，手动任务只显示冲突 |
| P3-d | MS Project XML 导出 | 待实施 | 由同一 MPXJ 计划模型生成 MSPDI：项目／阶段摘要、工作项树、ExtendedAttributes、日历和 `PredecessorLink`＋LinkLag；沿用导出历史、ZIP 与认证下载 |
| P3-r | 跨视图回归与发布门禁 | 待实施 | 任务列表、看板、日历、详情、模块／Epic 甘特、通知与活动回归；真实项目性能和 MS Project Desktop 对照通过后才发布 |

执行顺序固定为 **P3-a → P3-e → P3-b → P3-c → P3-d → P3-r**。P3-e 不再承担前端组件选型；它只验证无界面计算与文件互操作。现有甘特只通过标准化命令和变化集与服务端交互。

工作量按单人开发并包含自测估算：通用自定义字段约 8～12 日，阶段／统一行／WBS 约 4～6 日，独立依赖与计划 API 约 4～6 日，Java 排期服务及 Django 适配约 5～8 日，左栏与关系／Lag 约 6～9 日，自动／手动与变化集约 4～6 日，MS Project 导出约 3～5 日，跨视图与性能回归约 3～5 日；完整约 37～57 个开发日。默认采用 LGPL MPXJ，不包含商业组件许可。

## 12. 权限、归档与数据规则

### 12.1 权限原则

1. Wiki 聚合不得扩大项目页面的原始可见范围。
2. 私密页面仅按现有所有者及授权规则可见。
3. 项目页面权限继续以项目成员角色为准。
4. 模板可见不代表拥有目标对象的创建权限。
5. 所有写操作必须在服务端再次校验权限，不能只依赖前端隐藏按钮。

### 12.2 归档原则

1. 项目归档不删除页面，也不从 Wiki 聚合中隐藏页面。
2. 页面归档不删除页面正文和版本。
3. 归档对象默认只读。
4. 恢复操作必须校验当前项目和页面状态。
5. 删除与归档必须在数据、文案和权限上明确区分。

### 12.3 数据兼容

1. 存量页面默认标记为项目页面，不改变原有 URL。
2. 不批量复制项目页面到 Wiki。
3. 新增迁移必须配套迁移锁文件和测试。
4. 模板引用采用可迁移的数据结构，避免绑定源项目内部 ID。

## 13. UI 与非功能要求

### 13.1 UI 一致性

- 使用 Plane 现有 `List`、`ListItemLink`、`Button`、`Badge`、`Tabs`、`Dialog` 等组件。
- 侧边栏保持统一行高、图标尺寸、间距和选中态。
- 页面卡片、边框、背景、文字和状态色使用语义 token。
- 属性面板与工作项属性面板保持相同的“标签在左、值在右”结构。
- 不新增与 Plane 风格不一致的自定义侧栏、阴影和硬编码颜色。

#### 13.1.1 v1.11 复核结论（22 个新增页面/组件逐项过）

对 Wiki、客户、模板库三套新增界面的 `.tsx` 做静态审计，结论如下：

| 检查项 | 结论 |
| --- | --- |
| 字号是否误用 Tailwind 原生类（`text-xs/sm/base/lg/xl/2xl`） | 0 处。全部使用 propel 语义字号（`text-h*-semibold`、`text-body-*`、`text-caption-*`） |
| 硬编码颜色（`#rrggbb`、`bg-white`、`bg-black`、`text-gray-*`） | 0 处 |
| 任意像素值（`w-[123px]`、`text-[18px]` 等） | 0 处 |
| 列表行、工具条、页签、空态、按钮、菜单 | 全部复用既有组件（`ListItem`、`Tabs`、`Menu`、`Button`/`IconButton`、`EmptyStateDetailed`） |
| 按钮写法 | 一律 `label=` + `icon=`，无 `children`（propel 强约束） |
| 页面内边距 | 新增页统一用 `px-5`（33 处），与仓库既有页面一致；`px-page-x` 语义令牌仅 14 处在使用，两类并存属既有现状，未做批量替换 |

#### 13.1.2 新增硬性规则（v1.11 补）

1. **字号只允许 propel 语义类**：`text-h3/h4/h5-semibold`、`text-body-md/sm-*`、`text-caption-md/sm-*`。本仓库 Tailwind 未注册 `text-sm` 一类原生标度，误用会静默按 16px 渲染。
2. **输入类控件必须成套使用**：`Input` 必须包在 `InputGroup` 内；`TextArea` 必须包在 `TextAreaGroup` 内（`resize="none"` + `autoResize`，配 `maxRows`）。propel 的 `Input`/`TextArea` 叶子本身透明无边框，外框、圆角与聚焦态由 Group 提供。
3. **弹窗必须只有一个关闭入口**：`Dialog` 的 `onOpenChange` 必须把 `open === false` 映射到业务 `handleClose()`；需要防误触时保留 `disablePointerDismissal`，不要用空实现的 `onOpenChange` 把关闭请求吞掉（详见 B.9）。
4. **嵌套弹层的“点外部关闭”要在应用层兜底**：Base UI 1.8 在嵌套 modal 下 outside-press 不可靠，见 B.9。
5. **列表页不自带搜索框**：检索统一走顶部命令搜索（§9.5）。

#### 13.1.3 组件复用清单（v1.11）

新增界面能复用既有组件的一律不再自造，实际复用关系如下：

| 场景 | 复用的既有组件 | 说明 |
| --- | --- | --- |
| Wiki／客户／模板列表行 | `@/components/core/list` 的 `ListItem` | 行高、hover、圆角、尾部操作位一致 |
| 列表工具条按钮 | propel `Button`／`IconButton`（`variant="secondary"/"ghost"`） | 不再自写按钮样式 |
| 工具条筛选／排序／分组 | propel `Menu` + `MenuCheckboxItem`／`MenuItem` | 与工作区视图一致 |
| 页签 | propel `Tabs`（`variant="underline"`） | 与项目页签一致 |
| 空态 | `@plane/blocks/empty-state` 的 `EmptyStateDetailed` | 文案走上游 `empty_state.*` |
| 表单行（左标签右控件） | `@/components/core/form-row` 的 `FormRow` | 由客户弹窗提升为共享组件，模板弹窗复用 |
| 属性行 | `@/components/common/layout/sidebar/property-list-item` 的 `SidebarPropertyListItem` | 工作项弹窗属性卡与详情侧栏同构 |
| 模板选择器 | 新建 `components/template/template-picker.tsx`（供两个弹窗共用） | 唯一新造组件，因为工作项弹窗与建页弹窗本无此能力 |
| 过期／更新人展示 | 既有 `calculateTimeAgo`、`Avatar` | 不另造时间格式 |

结论：除模板选择器外，新增界面没有引入平行实现；模板选择器本身也建立在 propel `Menu` 之上。

#### 13.1.4 P1 新增区块的视觉规范（v1.13）

概览页新增的「项目更新／项目链接／附件」三块与既有一致，统一按下面这套写，不再逐块自定义：

| 元素 | 规范 | 备注 |
| --- | --- | --- |
| 区块容器 | `<section className="flex flex-col gap-3">` | 与状态／需要关注／最近活动同构，区块间距由父级 `gap-3` 统一给 |
| 区块标题 | `text-body-sm-medium text-secondary`（14px/500） | 不另造标题层级 |
| 区块级按钮 | propel `Button variant="secondary" size="sm" stretch="auto"` | 右上角，与模板库、Wiki 工具条同规格 |
| 空态 | `rounded-lg border border-subtle px-4 py-6` + 主文案 `text-body-sm-medium` + 提示 `text-caption-md-regular text-tertiary` | 与链接／附件块一致，不用 `EmptyStateDetailed`（区块内空态要轻） |
| 行 | `flex items-center gap-3 border-b border-subtle py-2.5 last:border-b-0` | 行高 40px 上下，末行不画线 |
| 行内次要文本 | `text-caption-sm-regular text-placeholder` | 域名、文件大小、上传人 |
| 健康度 | `text-success-primary`／`text-warning-primary`／`text-danger-primary` | 三点圆点＋文案，颜色只表达状态，不做背景块 |
| 弹窗 | propel `Dialog` + `FormRow` + `InputGroup`/`Input` | 与模板弹窗一致；`onOpenChange` 必须实现关闭，禁止空实现（§B.9） |

宽度处理：`691px` 窄窗下这三块的可操作按钮必须保持可见，因此不允许用 `hidden md:flex` 之类的断点隐藏（`md` 断点为 768px，窄窗会整天看不见）。

### 13.2 响应式

- 宽屏：项目概览采用主内容与属性栏双列。
- 窄屏：双列自动堆叠，列表操作进入更多菜单。
- Wiki 和模板库在窄屏下不得出现横向溢出。
- 新增弹窗沿用统一响应式行为。

### 13.3 可访问性

- 导航选中项使用 `aria-current`。
- 图标按钮提供可访问名称。
- 所有操作支持键盘聚焦和 Escape 关闭。
- 归档、错误和成功状态不能只依赖颜色表达。

### 13.4 国际化与主题

- 不硬编码界面文案。
- 新增 key 同步至全部语言包并重新生成类型。
- 中文、英文及其他语言下检查文本截断。
- 浅色和暗色主题均完成实际页面验证。
- **先查上游命名空间再新增**：本仓库已内置上游 `templates` 命名空间（`settings.*`／`dropdown.*`／`empty_state.*`／`toasts.*`／`delete_confirmation` 共 136 键，22 语言齐备），模板库与模板选择器直接复用；只在确有缺口处新增（本轮仅 `templates.list.*` 21 键＋`navigation.sidebar.templates` 1 键）。v1.11 曾误用全新 `template` 根键覆盖上游文件（键数一度从 4 193 掉到 4 105），已从备份全量恢复，此坑记入此处。

### 13.5 性能

- Wiki 聚合查询使用分页和项目摘要预取，避免 N+1 查询。
- 大列表使用现有虚拟列表或服务端分页策略。
- 项目概览统计接口避免重复计算和重复请求。
- 模板正文不应在列表接口中全量返回。

## 14. 测试与验收标准

### 14.1 Wiki 验收

1. 新建独立 Wiki 页面后，立即出现在“全部”和“独立 Wiki”中。
2. 新建项目页面后，仍保留在项目内，同时出现在 Wiki 合集中。
3. 项目归档后，其页面仍可见并显示“项目已归档”。
4. 页面归档后仍保留，并显示“已归档”。
5. 私密页面不会对无权限用户泄露标题、正文或项目摘要。
6. 项目页面原 URL、编辑器、版本和权限行为不变。
7. 删除页面与归档页面的列表表现符合定义。
8. 独立 Wiki 页面详情与项目页面编辑器行为一致：标题、正文、格式工具栏、图片/附件、大纲、版本历史、全宽与固定工具栏全部可用。
9. 独立页面正文输入后自动保存（约 2 秒去抖），刷新页面内容不丢；标题修改同样即时落库。
10. 独立页面支持创建副本、锁定/解锁、设为公开或私密、归档/恢复、删除（须先归档）；归档后正文转只读。
11. 归档/恢复在 SQLite 与 Postgres 下都不会因递归 SQL 报错（项目页与独立页共用同一段后代展开逻辑）。
12. 归档/恢复/锁定/可见性切换后无需刷新，顶栏徽标与编辑器只读态即时正确（详情重校验兜底，实测 400ms 内一致）。
13. 列表可按项目筛选（菜单列出当前工作区全部项目）、可按来源分组或平铺；平铺时每行显示来源标识。
14. 列表可排序：修改日期／创建日期／名称，配合升序或降序，切换后顺序与所选一致。
15. 收藏可从行内星标切换，“只看收藏”只留收藏页；收藏排在列表最前；侧栏“收藏”中的独立页面可直接打开对应详情。
16. 独立页面存在父子关系时按层级缩进展示，父行有折叠箭头，折叠后子树隐藏、箭头方向与无障碍名称同步切换；父页被筛掉时子页按根节点展示。
17. 行内“更多操作”提供在新标签页打开、复制链接、归档或恢复，已归档行额外出现删除；菜单项与详情页顶栏同源。
18. 归档/恢复/收藏在行内完成后，列表立即反映（归档行从“全部”消失、恢复行从“已归档”消失），无需手动刷新。

### 14.2 模板库验收（v1.11 已实测）

1. 管理员可创建、编辑、复制、归档（恢复）和删除模板。✅
2. 普通成员可浏览并在权限范围内使用模板；写操作仅管理员（接口层拒绝，非仅隐藏按钮）。✅（接口按 ADMIN 收紧，未做越权请求实测）
3. 工作项模板能够真实带入新建工作项：模板「Bug 复现步骤」→ 新建工作项弹窗选模板后标题为“复现步骤”、正文为三条清单、优先级为“高”，保存后 `2222-3` 详情与列表一致。✅
4. 页面模板能够同时用于独立 Wiki 和项目页面：模板库行内「使用模板」生成带正文的页面；「新建 Wiki 页面」弹窗选模板后自动填标题并带入正文（实测生成“周会纪要”页，正文“参会人：/结论：”）。项目页面侧复用同一页面创建接口，本次仅实测独立页。✅
5. 归档模板从列表消失并出现在“已归档”页签，可恢复。✅
6. 项目模板未完成前不显示虚假操作入口（接口显式拒绝 `project` 类型）。✅（v1.13 已补齐项目模板，此条随 §7.8 失效）
7. 模板不在页面内搜索：命令搜索输入 `复现` 出现「模板」分组。✅

### 14.3 项目概览验收（v1.10 已逐条实测）

1. 项目导航第一项为概览，当前页 `aria-current="page"`，图标与文案随语言切换。✅
2. 封面、标识、名称、描述、负责人、成员、项目周期与项目数据一致；无负责人显示“未分配”，无周期显示“—”。✅
3. 状态四项（本周完成／本周新增／未完成／逾期）、活动周期、需要关注四桶计数、右侧六项计数全部来自真实数据；把一条工作项 `target_date` 改到过去、另一条置为高优先级且无负责人后，两个桶立即显示对应行与计数，还原后回到空状态。✅
4. 右侧六个计数全部可点击：工作项→`/issues/`、周期→`/cycles/`、模块→`/modules/`、视图→`/views/`、页面→`/pages/`、日历→`/calendars/`；需要关注的行与活动行跳 `/browse/<identifier>/`。✅
5. 空项目、无周期项目、无工作项项目分别显示“今天没有进行中的周期”“当前没有需要关注的事项”“暂无活动”。✅
6. 不显示 Milestones 页签、项目健康度与“发布更新”。✅（v1.10 边界；v1.13 已按 §9.6 补齐项目更新与健康度；v1.14 起 Milestones／Releases 作为独立项目页上线，概览页签仍未启用，见 §11.7）
7. 版面与附录 B 数值一致：标题 24px/600/29px、区块标题 14px/500、主列 713px、右栏 296px、属性行高 32px、左内边距 40px。✅
8. 工程门禁：`ruff` 通过、`@plane/types` 与 `@plane/i18n` 重建、`sync:check` 4 193 键 22 语言齐平、`check:types` 仅剩基线 11 条既有错误、概览组件 oxlint 0 警 0 错、`web` 构建通过。✅

### 14.4 导航与 AI 验收（v1.12 已实测）

1. Wiki、模板库、客户与 AI 位于同级静态导航区（「模板库」之后即「AI 聊天」），与侧栏既有条目同一行高与选中态。✅
2. 页面刷新后选中态和路由保持正确。✅（`aria-current="page"`，主栏与预览栏一致）
3. AI 页面明确标注功能规划中，无可误导用户操作的控件。✅（全页 0 个可交互控件，仅图标＋标题＋说明）

### 14.5 工程门禁

每阶段至少完成：

- 后端模型、权限和 API 单元测试；
- 前端关键交互和权限测试；
- i18n 类型生成及同步检查；
- TypeScript 类型检查；
- oxlint / oxfmt；
- Web 构建；
- Django 迁移和迁移锁文件检查；
- 浅色、暗色、宽屏、窄屏及归档场景实测。

### 14.6 P1 验收（v1.13 已逐条实测）

1. 项目导航出现「收件箱」；进入 `/<slug>/projects/<id>/intakes/` 显示三页签与空态；新建 `2222-5 AOI 误判率偏高（0402 元件）` 后进入「未处理」，点「接受」移入「已处理」并显示绿色「已接受」。✅
2. 模板库「创建模板 → 从项目创建模板」可保存「IoT 硬件项目标准模板」；用其建项目时结果页显示 applied／skipped，继续跳新项目概览标题正确。✅
3. 概览「项目更新」可发布／编辑，健康度徽标随最新一条变化（实测“有风险”）。✅
4. 概览「项目链接」可新增 `https://` 链接并显示域名，可移除；非 http(s) 输入在弹窗内被拦截。✅
5. 概览「附件」可上传 txt（151 B）、列表显示名称／大小／上传人、可移除（toast「附件已移除」）、可下载（302 → 本地签名下载 200 + `text/plain`）。✅
6. Wiki 行内「加入收藏夹」列出收藏夹文件夹，选中后 toast「已加入「M071 交付物」」，侧栏收藏区出现该页面；项目页携带 `project_id` 时同样成功（缺 `project_id` 会被判不可见，属预期）。✅
7. Wiki「已归档」页签显示已归档页面（行文案“页面已归档”），行内「恢复」后从归档列表消失、回到「全部」。✅
8. 命令面板空查询显示「最近访问」分组（最多 8 条）；点工作项进入 `/browse/<项目标识>-<序号>`（实测 `2222-3 复现步骤` 正常渲染），页面跳 `/wiki/<id>`。✅
9. 工程门禁：`@plane/types`／`@plane/i18n` 重建，`sync:check` 4 270 键 22 语言齐平，`check:types` 仅剩基线 11 条既有错误（新增文件 0 新增错误），`web` 构建通过（`SPA Mode: Generated build\client\index.html`），后端 `manage.py check` 无问题。✅

### 14.7 P2 里程碑与发布验收（v1.14 已逐条实测）

1. 项目导航在「页面」之后出现「里程碑」「发布」两项，点击进入各自页面，面包屑显示「2222 › 里程碑／发布」，图标与文案随语言切换。✅
2. 里程碑页空态显示图标＋「暂无里程碑」＋提示；「新建里程碑」可填名称、目标日期、描述，提交后 toast「里程碑已创建」，列表出现 `DVT 样机冻结`（已计划 · 已完成 0/0 · Jan 15, 2027）。✅
3. 工作项侧栏「项目结构」常显「里程碑」「发布」两行，初始「未设置」；选 `DVT 样机冻结` 后数据库 `Issue.milestone` 落库，刷新页面仍回显该名称（不再显示“未设置”）。✅
4. 发布页「新建发布」保存 `V1.0 量产版`（未发布 · 0/0 · Mar 31, 2027）；工作项侧栏挂到该发布后，发布页显示「已完成 0 / 1 个工作项」。✅
5. 发布行菜单「标记为已发布」后状态变「已发布」、日期变「发布于 Dec 11, 2026」（按浏览器本地时区，不再出现 UTC 少一天），后端 `released_at` 自动派生；「退回未发布」可逆。✅
6. 里程碑行菜单「标记为进行中」后状态徽标变「进行中」并 toast「里程碑已更新」；「标记为已完成」同样可用；两项在已达该状态时隐藏。✅
7. 里程碑／发布接口对跨项目 `milestone_id`／`release_id` 返回 400；`DELETE` 为软删，工作项保留且关联置空（`SET_NULL`）。✅
8. 工程门禁：迁移 `0132_milestones_and_releases` 已 migrate 且锁文件同步，`manage.py check` 无问题；i18n 22 语言 4 323 键齐平；`check:types` 仅基线 11 条；`web` 构建通过。✅

### 14.8 v1.15 遗留三项验收（已逐条实测）

后端（Django test client，工作区 111）：

1. `GET /api/workspaces/111/imports/` 返回 200 且为数组；项目级导入历史与工作区历史同构。✅
2. `POST /api/workspaces/111/page-labels/` 新建返回 201 且颜色原样回显；重名返回 400 `LABEL_NAME_ALREADY_EXISTS`；非 `#RRGGBB` 配色返回 400 `Enter a valid color.`。✅
3. `PATCH /page-labels/<id>/` 改名生效；`POST /pages/<id>/labels/` 返回 `{label_ids}`；Wiki 列表行出现同名 `label_details`；`GET /wiki/pages/?label_id=` 只返回已打标页面；空数组可清空；`DELETE` 返回 204 且 `PageLabel` 一并清除。✅

前端（内置浏览器，1280×960 与 681×730 两档）：

4. 工作区设置侧栏出现「功能 › 页面标签」「功能 › 集成」「开发者 › 导入」；三页均可打开，均有面包屑与标题。集成页此前“没有权限”的问题已消失。✅
5. `/settings/page-labels` 新建 `回归-规范`（#2E90FA）→ toast「标签已创建」并出现在列表；列表行含圆点、描述与编辑/删除。✅
6. Wiki 列表工具条出现「标签」筛选；行内「标签」菜单勾选后行标题出现蓝色 chip；筛选「回归-规范」后只剩该页面，切回「全部标签」恢复。✅
7. 项目导入页上传 2 行 CSV（Title／Priority／Due Date／Description）→「校验」显示「2 / 2 行有效」与两条预览 →「导入」toast「已创建 2 个工作项」，历史区出现「已完成 · CSV · Dec 11, 2026 09:32 · 已创建 2 个工作项」，表单自动复位。✅
8. 工程门禁：`@plane/types`／`@plane/constants`／`@plane/i18n` 重建，`sync:check` 4 371 键 22 语言齐平；`check:types` 只剩 6 条既有基线错误（且本次顺带修掉 importer service 3 条旧错误）；`web` 构建通过（`SPA Mode: Generated build\client\index.html`）。✅

> 实测数据已清理（导入的 2 个工作项、测试标签与关联、导入记录均删除），复验后 Wiki 无残留 chip、导入历史为空。

### 14.9 P3 计划协同与 MS Project 验收（引擎规则已测，Plane 集成待实施）

详细权威规则见 §24。以下 ✅ 仅表示独立 MPXJ 验证，不表示 Plane 功能已经落地。

1. ✅ MPXJ 16.10.0 `MicrosoftScheduler` 在真实 JVM 中运行；42 项功能断言全部通过，连续三次重跑通过，性能数据单独记录而不计为功能断言。
2. ✅ `3FS+2D` 固定样本：前置项 2027-01-04 08:00 → 2027-01-06 17:00，后置项 2027-01-11 08:00 → 2027-01-12 17:00。
3. ✅ FS 跨周末、`FS-1D`、项目假日、后置项专属日历、多前置、多级级联、`SS+1D` 和 `FF+1D` 均有精确日期断言。
4. ✅ 项目／阶段／工作项／子工作项生成 Task ID 1～8、WBS `1／1.1／1.1.1／1.1.3.1` 和 OutlineLevel 1～4，日期与编码断言全部通过。
5. ✅ 自动后置任务会被重算到最早可行日期，已有较晚日期可能被提前；手动任务在相同关系下保留原日期。Plane 必须实现显式计划模式和变化集预览，禁止直接全量覆盖。
6. ✅ 循环关系抛出 `org.mpxj.cpm.CycleException`；生产 API 仍需在调用引擎前做业务化成环校验。
7. ✅ MSPDI 原始字段已核对：Task 4 的 `PredecessorUID=3`、`Type=1`、`LinkLag=9600`、`LagFormat=7`、WBS=`1.1.2`；回读后日期、FS、来源 Task ID 3 和 `2.0d` Lag 保留。
8. ⬜ 使用真实 Microsoft Project Desktop 打开随附 XML，首次显示及再次 Recalculate 后，任务、层级、日历、日期和依赖均一致。这是发布硬门槛，当前未完成。
9. ⬜ Plane 继续使用现有 React／MobX 甘特；生产依赖图、网络请求和 DOM 中不出现 DHTMLX／Bryntum 替代组件，不并行维护第二套甘特行状态。
10. ⬜ 甘特可创建、显示、编辑和删除 FS／SS／FF＋Lag；自关联、重复关系、非法摘要行和无权限落点均不落库。
11. ⬜ 左栏列显隐、排序、调宽保存到当前计划视图；表头和数据行对齐，动态宽度下拖动、缩放和 SVG 连线无坐标偏移。
12. ⬜ 前置／后置单元格支持 `3FS+2D`、`3FS-2D` 和稳定工作项标识；Task ID 从完整计划树解析为 UUID，数据库不持久化行号。
13. ⬜ 单元格、右侧连线、详情和 XML 读取同一 `IssueScheduleDependency`；现有 Relates to／Duplicate／Blocked by 等 `IssueRelation` 行为不变。
14. ⬜ `dry_run` 返回逐项旧日期、新日期、原因、冲突和 base_version；确认后单事务提交，过期版本和任一权限／校验失败均不产生部分更新。
15. ⬜ 自动任务执行 MPXJ 全计划 CPM；手动任务只显示冲突不自动改日期。项目／阶段摘要日期由子项派生且只读。
16. ⬜ 任务列表、看板、日历和详情收到同一变化集；按日期排序产生的位置变化有明确提示。模块／Epic 甘特默认不开启新能力。
17. ⬜ 通用自定义字段按视图请求加载，不无条件注入所有工作项列表序列化器；默认隐藏、无数组 N+1 查询，历史值不受字段软删除影响。
18. ⬜ 真实 Plane 日历完成每日工作时段、半天例外、调休和时区测试；1000／5000 工作项完成端到端性能与并发回滚测试。
19. ⬜ 工程门禁沿用 §14.5；新增后端依赖、排期契约和导出单测，前端连线与变化集测试，22 语言同步、类型检查及 Web 构建全部通过。

## 15. 主要风险与控制措施

| 风险 | 影响 | 控制措施 |
| --- | --- | --- |
| Wiki 聚合导致越权 | 私密页面或跨项目内容泄露 | 服务端按页面类型分别鉴权，并增加权限回归测试 |
| 归档过滤沿用现有项目页面逻辑 | 归档项目页面再次消失 | 聚合查询明确包含归档项目，并增加专项测试 |
| 复用 `is_global` 改变原语义 | 搜索和现有页面行为回归 | 使用独立 `page_kind` 字段 |
| 项目模板绑定源项目 ID | 创建项目时引用失效 | 使用名称映射和创建预览，服务端校验 |
| 概览堆叠未实现功能 | 形成大量空壳页面 | 只展示真实数据，未实现能力不显示入口 |
| 第一阶段范围过大 | 核心功能无法形成闭环 | 严格按 P0、P1、P2 分阶段交付 |
| UI 再次形成多套规范 | 维护成本和视觉不一致 | 统一应用壳层、组件和语义 token，禁止自绘重复导航 |
| 甘特连线与虚拟列表、折叠状态失配 | 悬空箭头、错位或性能下降 | 统一 SVG 坐标层，只从可见行与实时块位置派生坐标；覆盖分页、折叠、缩放与横向扩展测试 |
| 日期级联跨项目部分成功 | 项目间计划不一致 | 新增工作区级事务性批量保存，统一鉴权与校验，失败整体回滚 |
| 既有有向环导致级联不收敛 | 浏览器卡顿或重复位移 | 传播过程记录访问状态与累计位移；新增关系做自关联和重复校验，既有环不自动修复，只显示冲突 |
| MS Project XML 只通过语法校验 | 文件存在但桌面软件无法正确识别 | 以真实 MS Project Desktop 打开后的任务、层级、日历、资源和依赖为最终验收 |
| 把导出顺序生成的结构码当成受控业务 WBS | 调整顺序后编码变化，外部基线失效 | 明确默认 WBS 只是快照；稳定追溯用 UUID／工作项标识；受控 WBS 另立编码与变更模型 |
| 用 Task ID 直接持久化依赖 | 重排后关系指向其他工作项 | Task ID 只用于输入解析和显示，数据库始终保存工作项 UUID；重排前后做关系不变量测试 |
| 多 Cycle 历史数据直接加唯一约束 | 迁移失败或静默丢失阶段归属 | 先审计并逐项确定保留阶段，再迁移和加条件唯一约束；子项统一继承根阶段 |
| 自定义字段类型／选项被任意修改 | 旧值无法解释或被清空 | 类型仅允许无损转换；选项优先归档，删除前迁移引用；所有值由后端按定义校验 |
| 把 MPXJ 全计划重算误当“只推不拉” | 自动任务已有日期被提前，多个视图同时变化 | 存量工作项默认手动；自动模式显式开启；所有提交先 `dry_run` 展示逐项旧／新日期 |
| 在 Django worker 内嵌入 JVM | 原生依赖、内存和 worker 生命周期互相影响 | 使用独立无状态 Java 排期服务；Django 只负责应用事务与权限 |
| 跨文件或筛选后依赖引用缺失 | MS Project 导入报错或关系丢失 | 仅导出双方均在同一 XML 内的依赖；其余进入跳过报告，不生成无效 UID |
| 将 Plane 单日任务误当里程碑 | 甘特语义被改变 | 单日工作项仍是普通任务；只有 `Milestone` 实体映射为 MS Project 里程碑 |

## 16. 参考资料

以下来源用于核对进阶版的信息架构和可见功能，具体实现以本方案及本地仓库为准：

- [Plane 进阶版 Wiki](https://app.plane.so/fanfanfan/wiki/)
- [Plane 进阶版 Wiki 资料库](https://app.plane.so/fanfanfan/wiki/library/)
- [Plane 进阶版 AI](https://app.plane.so/fanfanfan/ai-chat/)
- [Plane 进阶版模板设置](https://app.plane.so/fanfanfan/settings/templates/)
- [Plane 进阶版工作区设置](https://app.plane.so/fanfanfan/settings/)
- Plane 进阶版项目概览：`/:workspaceSlug/projects/:projectId/overview`
- [Plane 官方文档：Dependencies in Timeline](https://docs.plane.so/core-concepts/issues/timeline-dependency)（2026-12-02 更新；用于核对 FS／SS／FF、连接点拖放、冲突颜色和日期级联口径）
- [Microsoft Learn：PredecessorLink Element](https://learn.microsoft.com/en-us/office-project/xml-data-interchange/predecessorlink-element?view=project-client-odc)（用于核对 MS Project XML 的依赖、关系类型与 LinkLag 单位）
- [Microsoft Learn：Task Element](https://learn.microsoft.com/zh-cn/office-project/xml-data-interchange/task-element?view=project-client-2016)（用于核对任务 UID、大纲、优先级、开始／完成日期和持续时间结构）
- [Microsoft Support：Predecessors tab](https://support.microsoft.com/en-US/project/task-information-dialog-box-predecessors-tab)（用于核对 FS／SS／FF／SF、Task ID 输入、Lag 与后置任务日历）
- [MPXJ：使用 CPM Scheduler 与 MicrosoftScheduler](https://www.mpxj.org/howto-use-cpm/)（用于无界面排期、限制口径和 MSPDI 写出）
- [MPXJ：Python 入门](https://www.mpxj.org/howto-start-python/)（本轮独立验证环境；生产仍采用独立 Java 服务）
- [MPXJ：项目与许可](https://www.mpxj.org/)（LGPL、文件格式支持及引擎边界）
- [DHTMLX Gantt Community：功能与许可](https://www.npmjs.com/package/dhtmlx-gantt?activeTab=dependencies)（v1.18 历史研究；v1.19 不再作为生产路线）
- [DHTMLX Gantt：Auto Scheduling](https://docs.dhtmlx.com/gantt/guides/auto-scheduling/)（自动排程为 Pro；用于核对 Lag／Lead 和环检测能力）
- [Bryntum 8：Community／Core／Enterprise 分层](https://bryntum.com/blog/whats-new-in-v8/)（用于备选组件许可、轻量调度与 MS Project 导入版本边界）

---

## 17. 附录 A：执行前置条件

本章把 v1.0 评审提出的 6 项前置逐项落到可执行决策，作为 P0-1 至 P0-3 的开工门槛。P0-0（壳层导航）不受本章约束，可立即开工。

### A.1 前端页面状态层扩展

**现状（已核实）**

- `apps/web/hooks/store/use-page-store.ts:13` 仅定义 `EPageStoreType.PROJECT = "PROJECT_PAGE"`，`usePageStore` 只有 `context.projectPages` 一个分支。
- `apps/web/services/page/project-page.service.ts` 全部方法签名为 `(workspaceSlug, projectId, ...)`，请求路径固定为 `/api/workspaces/{slug}/projects/{projectId}/pages/`。
- 全仓 11 个文件引用 `EPageStoreType.PROJECT`：`components/pages/pages-list-main-content.tsx`、项目页面列表与详情路由（`pages/(list)/page.tsx`、`pages/(list)/header.tsx`、`pages/(detail)/header.tsx`、`pages/(detail)/layout.tsx`、`pages/(detail)/[pageId]/page.tsx`）、`components/modals/project-level.tsx`、`hooks/use-favorite-item-details.tsx`、`components/power-k` 上下文与命令、`hooks/store/use-page-store.ts`。

**决策**：新增 `WORKSPACE` store，不改造 `PROJECT`，避免为 Wiki 引入回归面。

**实现**

1. `use-page-store.ts` 增加 `WORKSPACE = "WORKSPACE_PAGE"`，`TReturnType` 增加 `IWorkspacePageStore`，`usePageStore` 增加分支。
2. 新增 `services/page/workspace-page.service.ts`，与 `ProjectPageService` 接口对齐但去掉 `projectId`：`fetchAll`、`fetchById`、`create`、`update`、`updateAccess`、`archive`、`unarchive`、`remove`、`restore`，路径统一为 `/api/workspaces/{slug}/pages/...`。
3. 新增 `store/pages/workspace-page.store.ts`：列表、根级 ID、`getPageById`、创建与归档后的局部更新。优先抽出 `project-page.store.ts` 的公共结构；若耦合过深则独立实现，不为了复用去改动项目 store 的既有行为。
4. `lib/store-context.tsx` 的 `StoreProvider` 注册 `workspacePages`。
5. 组件层把 `storeType` 显式化为 prop（默认值 `PROJECT`），`projectId` 改为可选：`pages-list-main-content.tsx`、页面列表与详情的 `header.tsx`、`layout.tsx`、`[pageId]/page.tsx`。编辑器只允许依赖 `workspaceSlug` 与 `pageId`；附件归属、页面互链、项目内搜索等依赖项目上下文的逻辑在 `projectId` 缺失时降级而不是报错。
6. 11 个既有引用点逐个显式传入 `storeType={EPageStoreType.PROJECT}`，禁止依赖默认值。

**验收**

- 项目页面列表、详情、收藏与 Power-K 上下文行为零回归。
- 独立 Wiki 页面在无 `projectId` 条件下可创建、编辑、归档、恢复。
- `tsc --noEmit` 维持既有 11 条基线，不新增错误。

### A.2 聚合查询独立设计

**现状（已核实）**

`apps/api/plane/app/views/page/base.py:90-120` 的 `PageViewSet.get_queryset()` 叠加四重条件：

1. `workspace__slug = slug`；
2. `projects__project_projectmember__member = user`、`is_active=True`、`projects__archived_at__isnull=True`（内连接，未挂 `ProjectPage` 的独立 Wiki 页面会被直接排除，归档项目页面也会被排除）；
3. `parent__isnull=True`（只返回顶级页面）；
4. `Q(owned_by=user) | Q(access=0)`。

**决策**：不改该方法，另建聚合端点。改动它会同时破坏项目页面列表的语义和层级过滤。

**实现**

1. 新增 `WorkspacePageAggregateView`（`BaseAPIView`，仅 GET），路由 `/api/workspaces/{slug}/pages/aggregate/`。
2. 可见性取并集，而不是叠加项目过滤：
   - 独立 Wiki：`Q(page_kind="wiki") & (Q(owned_by=user) | Q(access=<工作区公开>))`
   - 项目页面：`Q(page_kind="project") & Q(projects__project_projectmember__member=user) & Q(projects__project_projectmember__is_active=True)`
3. **不过滤** `projects__archived_at`，改为标注：`project_archived_at = Min(projects__archived_at)`、`page_archived_at = archived_at`，由前端区分“已归档”与“项目已归档”。
4. 多项目关联会产生重复行，必须 `distinct()`；项目摘要取首个关联项目的 `id`、`name`、`identifier`。
5. 不做 `parent__isnull` 过滤：返回 `parent_id` 供前端组树；同时支持 `?flat=true` 走平铺列表。
6. 排序复用 `PAGE_ORDER_BY_ALLOWLIST` 与 `sanitize_order_by`，默认 `-updated_at`，`id` 作为分页稳定键。
7. 新建 `PageAggregateSerializer`：页面基础字段 + 项目摘要 + 两个归档字段 + `access`；**不返回** `description_html`，避免列表接口拖大。
8. 新建 `WorkspacePageAggregatePermission`：工作区成员可读，不承担写权限；页面私密性由 queryset 控制。
9. 索引与预取：`select_related("owned_by")`、`prefetch_related("projects")`；分页 20~50 条。

**必测场景**

- 公开独立 Wiki 页面对任意成员可见；
- 他人私密 Wiki 页面不可见（列表与详情均不可见）；
- 归档项目的页面仍返回且带 `project_archived_at`；
- 同一页面挂两个项目时不出现重复行；
- 已删除页面不进入列表。

### A.3 项目概览活动口径

**现状**：无 `ProjectActivity` 模型；`bgtasks/webhook_task.py:485` 的 `model_activity` 只写 webhook 日志，不可用于渲染。

**决策**：一期活动流只取 `IssueActivity`，辅以项目创建/更新两条静态记录；不新增模型。

**实现**

- 单端点返回概览全量数据，避免前端并发 6 个请求：`GET /api/workspaces/{slug}/projects/{project_id}/overview/`，响应体分 `counts`、`attention`、`activity`、`properties` 四段。
- 活动查询：`IssueActivity.objects.filter(project_id=..., created_at__gte=now-30d).select_related("actor", "issue").order_by("-created_at")[:15]`。
- 文案由 `verb` / `field` / `old_value` / `new_value` 组合，i18n 模板化，不允许后端拼中文。
- 明确不入流：项目设置、成员变更、状态与标签定义、周期/模块/页面变更。活动区标题下标注“仅显示工作项动态”，避免用户以为活动流不完整。
- 后续引入 `ProjectActivity` 时保持响应结构不变，仅增加 `source` 字段区分来源。

**验收**：空项目与无活动项目显示空状态；活动条数 ≤15；条目可点击跳转到对应工作项。

### A.4 模板带入策略

**决策**：模板只在“新建”时应用，只读引用，不回写、不双向同步。

**工作项模板**

- 允许带入：`name`、`description_html`、`priority`、`estimate_point`、`label_ids`（按标签名称重映射到目标项目）、`type_id`（无法映射则忽略）。
- 不带入：负责人、状态、周期、模块、开始/目标日期（避免把模板创建时间带进新对象）。
- 冲突规则：仅填充用户尚未手动修改的字段；用户已输入的内容不覆盖。

**页面模板**

- 创建时随 `POST` 提交 `description_html` 与 `description_stripped`，正文复制而非引用；页面模板正文沿用编辑器的 `TDocumentPayload` 结构。
- 模板修改或删除不影响已创建的页面。

**项目模板**（P1）：创建前提供预览，状态、标签、模块按名称重新映射，映射失败项在预览中显式提示，禁止复用源项目内部 ID。

### A.5 归档与恢复权限矩阵

角色缩写：WS-A 工作区管理员、WS-M 工作区成员、P-A 项目管理员、P-M 项目成员、PO 页面所有者、G 访客。

| 动作 | WS-A | WS-M | P-A | P-M | PO | G |
| --- | --- | --- | --- | --- | --- | --- |
| 查看公开独立 Wiki 页面 | 可 | 可 | — | — | 可 | 可（工作区公开时） |
| 查看私密独立 Wiki 页面 | 可 | 仅本人或被授权 | — | — | 可 | 不可 |
| 编辑独立 Wiki 页面 | 可 | 仅本人或被授权 | — | — | 可 | 不可 |
| 归档 / 恢复独立 Wiki 页面 | 可 | 仅本人 | — | — | 可 | 不可 |
| 查看 / 编辑项目页面 | 可 | 可 | 可 | 可 | 可 | 不可 |
| 归档 / 恢复项目页面 | 可 | 不可 | 可 | 不可 | 可 | 不可 |
| 查看归档项目的页面 | 可 | 可 | 可 | 可 | 可 | 不可 |
| 编辑归档项目的页面 | 不可 | 不可 | 不可 | 不可 | 不可 | 不可 |
| 取消项目归档 | 可 | 不可 | 不可 | 不可 | 不可 | 不可 |
| 删除页面（入回收站） | 可 | 不可 | 可 | 不可 | 可 | 不可 |
| 从回收站恢复 | 可 | 不可 | 可 | 不可 | 可 | 不可 |

补充规则：

1. 归档是状态变化，不删除正文与版本；删除才进入回收站。
2. 归档项目的页面一律只读，只允许查看与复制，不允许编辑。
3. 所有写操作服务端二次校验，前端隐藏按钮不作为权限依据。
4. 恢复已归档页面需同时满足：页面 `archived_at` 存在、所属项目未删除；项目已归档时先恢复项目。

### A.6 迁移串行顺序

**现状**：`apps/api/migrations_lockfile.txt` 当前为 `db: 0127_project_calendar`。

**顺序**

| 序号 | 迁移 | 内容 | 依赖 |
| --- | --- | --- | --- |
| 0128 | `page_kind` | `Page.page_kind` 字段、索引、存量回填 | 无 |
| 0129 | `workspace_template` | `WorkspaceTemplate` 模型与索引 | 无（可与 0128 并行开发，串行合入） |

执行规则：

1. 每个迁移单独 PR，`makemigrations` 会自动重写 lockfile，提交时 lockfile 只保留最新一条，禁止手改。
2. 冲突处理按 AGENTS.md：合并 `preview`、删除本地迁移、重跑 `makemigrations`。
3. `page_kind` 使用 `default="project"` 保证存量安全；如需显式回填，用 `RunPython` 内 `Page.objects.filter(page_kind="").update(page_kind="project")` 批量更新，禁止逐行 `save()`。
4. 索引：`Index(fields=["workspace", "page_kind", "archived_at"])`，支撑聚合查询。
5. 回滚：`page_kind` 有默认值可安全回退；`WorkspaceTemplate` 为独立表，可整表回退。
6. 合入前必须通过 `migration-check.yml` 与迁移锁文件一致性检查。

---

## 18. 附录 B：UI 尺寸规格（线上 F12 实测）

本章数值全部取自 Plane 进阶版线上页面运行时实测，不来自设计稿或目测，用于保证本地实现与线上尺寸一致。

### B.1 采集方法与环境

- 页面：`https://app.plane.so/fanfanfan/`（Business 试用账号，已登录）。
- 逻辑视口：宽 1440、高 900（`Emulation.setDeviceMetricsOverride` 生效后 `window.innerWidth = 1440`）。
- 方法：对目标元素读取 `getBoundingClientRect()` 取宽高坐标，读取 `getComputedStyle()` 取字号、行高、字重、内边距、圆角；同时读取根节点 CSS 变量核对设计令牌。
- 令牌核对：线上 `--control-height-md = 1.75rem`、`--control-radius-md = 0.375rem`，与本地 `@makeplane/propel@0.9.7` 的 `styles/variables.css` 完全一致，因此控件尺寸以令牌为准即可与线上对齐。

### B.2 壳层与导航

| 元素 | 线上实测 | 落地方式 |
| --- | --- | --- |
| 产品栏图标列（Work/Wiki/AI/设置） | 容器宽 44px，单项 44×47，图标 `size-5`（20px） | 本方案不新增产品栏；如需对齐按 44px |
| 主侧栏宽度 | 250px | 复用 `packages/constants/sidebar.ts` 的 `SIDEBAR_WIDTH = 250` |
| 侧栏导航行 | 高 32px、圆角 8px、左右 padding 8px、图标与文字 gap 8px、行间 1px | `h-8 rounded-lg px-2 gap-2`，容器 `gap-px` |
| 侧栏一级项文字 | 14px / 500 | `text-sm font-medium` |
| 侧栏项目导航项文字 | 13px / 500 | `text-[13px] font-medium` |
| 项目分组标题行 | 高 32px、14px / 500 | 同导航行，仅文字层级不同 |
| 内容区顶栏 | 高 48px（Wiki 页 `main` 内首个 header 实测 48） | `h-12` |
| 顶栏图标按钮 | 24×24（布局切换页签 29×24） | `size-6` |
| 顶栏页签 | 高 24px（概览 72×24、里程碑 81×24） | 复用现有 `Tabs` |
| 内容区左内边距 | 40px（`main` 起点 x=319，标题 x=359） | 概览页 `px-10` |
| 右侧属性栏 | 行宽 271px，起点 x=1136、右边界 1432，栏位约 296px | 280~296px，行高 32px |

### B.3 排版

| 元素 | 线上实测 |
| --- | --- |
| 页面标题（h1） | 24px / 600 / 行高 28.8px（1.2） |
| 区块标题（状态、最新动态、需要关注、活动） | 14px / 500 / 行高 21.56px |
| 属性栏标签 | 13px / 450，标签列宽 120px，行高 32px |
| Wiki 首页欢迎语 | 16px / 400 |
| 侧栏文字颜色 | 主文本接近 `oklch(0.9235…)`，次要文本 `oklch(0.7655…)` —— 对应本地 `text-primary` / `text-tertiary` |

### B.4 控件令牌（与线上同版本）

| 令牌 | 值 |
| --- | --- |
| `--control-height-xs / sm / md / lg / xl / 2xl` | 20 / 24 / 28 / 32 / 36 / 40 px |
| `--control-padding-x-*` | 6 / 8 / 10 / 12 / 14 / 16 px |
| `--control-radius-xs` | 4px |
| `--control-radius-sm / md / lg` | 6px |
| `--control-radius-xl / 2xl` | 8px |
| `--control-glyph-*` | 14 / 14 / 16 / 16 / 16 / 20 px |
| `--popup-width-min / max` | 204 / 400 px |
| `--default-border-width` | 1px |
| 卡片圆角 | 8px |
| 页面级 padding 令牌 | `--padding-page = 1.35rem`（21.6px）；概览页实际为 40px 左内边距，按实测值实现 |

### B.5 项目概览布局实测

| 元素 | 线上实测 |
| --- | --- |
| 主内容列宽 | 713px（x=359~1072） |
| 右侧属性栏 | 271~296px，属性行高 32px |
| 项目标题基线 | 标题 y=321，高 29px |
| 区块顺序 | 状态 → 最新动态 → 需要关注 → 活动 |
| 区块下间距 | 12px（卡片 `padding-bottom: 12px`） |
| 页签位置 | 顶栏内 y=52，高 24px，左起 x=342 |

### B.6 落地硬性规则

1. **禁止自造尺寸**：新增或改造的界面一律使用上表数值、propel 令牌或 `packages/constants` 常量，不允许出现来源不明的 `h-[43px]`、`text-[15px]` 之类数字。
2. 一级导航项固定为 `h-8 rounded-lg px-2 gap-2 text-sm font-medium`，选中态 `bg-layer-transparent-selected` + `aria-current`，与线上实测 32px/8px 一致。
3. 新增页面标题使用 `text-h3-semibold`（实测 24px/600/28.8px）。~~原写法 `text-2xl font-semibold leading-[1.2]` 在本仓库无效，见下方 v1.10 修正。~~
4. 区块标题使用 `text-body-sm-medium`（实测 14px/500）。~~原写法 `text-sm font-medium` 同样无效。~~
5. 属性栏沿用“标签在左、值在右、行高 32px、标签 12~13px”的既有结构（本项目用 `text-caption-md-regular` 12px 标签＋`text-body-sm-regular` 14px 值）。
6. 图标按钮：顶栏 `size-6`，侧栏 `size-4`，与实测一致。
7. 概览页内容区左内边距 40px（`px-10`）；列表页沿用现有列表容器内边距，不另设。
8. 每个新增页面交付前，在 1440 宽视口截图，与线上同页面并排比对，尺寸偏差超过 2px 必须修正后重新提交。

> **v1.10 修正（重要）**：本仓库的 Tailwind 主题只注册了 propel 的语义字号类，构建产物中不存在 `text-sm`／`text-base`／`text-lg`／`text-xl`／`text-2xl`／`text-3xl`。误用这些类不会报错，浏览器直接按默认 16px 渲染（项目概览首版即如此）。可用字号只有 `text-body-*`、`text-caption-*`、`text-h2-semibold`~`text-h6-semibold`、`text-11`／`text-13`／`text-40`。对照关系：24px/600 → `text-h3-semibold`；20px/600 → `text-h4-semibold`；18px/600 → `text-h5-semibold`；16px/500 → `text-body-md-medium`；14px/500 → `text-body-sm-medium`；14px → `text-body-sm-regular`；12px → `text-caption-md-regular`；11px → `text-caption-sm-regular`。新增界面前先按此表取类，并在浏览器里读 `getComputedStyle().fontSize` 复核。

> **v1.11 补第 9 条：控件必须成套使用**。propel 的输入叶子是透明的：`Input` 只有包在 `InputGroup` 里才有边框、背景与聚焦环；`TextArea` 只有包在 `TextAreaGroup` 里才有同样的外框（`TextAreaGroup` 负责边框、圆角、聚焦/错误态与 resize 手柄）。单独放 `TextArea size="xl" surface="field"` 不会报错，但渲染出来是一片无框文字（模板弹窗与客户弹窗首版即如此，见 §13.1.1）。标准写法：`<TextAreaGroup resize="none"><TextArea size="xl" surface="field" autoResize maxRows={n} …/></TextAreaGroup>`。

### B.7 未取得实测的项（执行时补测）

线上站点在后续多次页面切换后持续白屏，以下三项未取到运行时数值，禁止凭印象填写：

| 未测项 | 临时口径 | 补测时点 |
| --- | --- | --- |
| 工作项列表行高 | 沿用本地现有列表行实现，不改动 | P0-0 开工前补测 |
| 模板库卡片与页签尺寸 | 沿用现有 `Tabs` 与卡片（圆角 8px） | P0-3 开工前补测 |
| Wiki 资料库页标题尺寸 | 按页面标题 24px/600 实现 | P0-1 开工前补测 |

### B.8 创建/编辑工作项弹窗（复测与修正）

同一环境（1440×900、逻辑视口已生效）重新实测“创建工作项”弹窗，原实现整体偏大一档，已按实测修正。

**修正对照**

| 项 | 旧实现（错误） | 线上实测 | 现实现 |
| --- | --- | --- | --- |
| 弹窗宽度 | `full` = 1280（1440 视口下整屏） | 1000（`DialogContent size="xl"` = `w-250`） | `size="xl"`，默认不展开 |
| 弹窗高度 | 740（固定撑满） | 563（内容自适应，上限 `100dvh-10rem` = 740） | 561 |
| 顶距 | 80 | 80（`DialogPopup` 固定 top-80） | 80 |
| 弹窗标题 | 24px / 700 / 32 | 20px / 600 / 24 | 20px / 600 / 24 |
| 标题输入 | 28px / 600 / 33.6 | 20px / 500 / 25 | 20px / 500 / 25 |
| 右列属性卡 | 416 宽、padding 20、无边框 | 380 宽、padding 16、1px 边框、圆角 12 | 380 / 16 / 边框 |
| 两列间距 | 32 | 19 | 19 |
| 属性行间距 | 10 | 8 | 8 |
| 属性标签列 | 120 | 128 | 128 |
| 底栏按钮高度 | 28 | 32 | 32 |
| 关闭/收起按钮 | 20×(20) | 24×24 | 24×24 |
| 项目/类型 chips 位置 | 在弹窗 header 内（标题下方独立一行） | 与属性卡同一顶线（y=137），属于左列首行 | 移入左列顶部 |

**完整实测基准（修正后本地已对齐）**

| 元素 | 线上实测 | 本地复测 |
| --- | --- | --- |
| 弹窗外框 | 1000×563，圆角 12，1px 边框 | 1000×561 |
| 内边距 | 16（compact 四边 `p-4`） | 16 |
| 左列宽 | 567 | 564 |
| 右列卡 | 380×425，起点 x=823 / y=137，padding 16，gap 16，圆角 12 | 380×423，x=819 / y=137，16 / 16 / 12 |
| 弹窗标题 | 20/600/24，y=97 | 20/600/24，y=97 |
| 标题输入 | 20/500/25，y=181 | 20/500/25，y=181 |
| 标题→描述 | 12 | 13 |
| 描述正文 | 15px / 24px，行高 24 | 一致（编辑器默认） |
| 项目 chip | 79×24，padding 0 8，圆角 6，y=137 | 81×24，0 8，6，y=137 |
| 属性行 | 32 高、行间 8、标签列 128、值控件 219×32 | 32 / 8 / 128 / 211×32 |
| 底栏 | 999×65，padding 16，border-top 1px，gap 12 | 999×65，同 |
| 主按钮 | 94×32（padding 0 12，圆角 6） | 52×32（文案“保存”较短，尺寸规则一致） |
| 关闭/收起 | 24×24，上/右各 16 | 24×24 |

**残余差异（视觉不可辨，记录备查）**

1. 左列 564 vs 567、右卡 x=819 vs 823：由 `DialogBody` 的 `-m-0.5 p-0.5` 负边距补偿与 1px 边框计位造成，累计 4px，不影响观感与断点行为。
2. 值控件 211 vs 219：本站属性行标签列与值控件之间保留 8px 间距，线上为 0；改为 0 会同时影响工作项详情侧栏，故保留。
3. 描述工具条（子工作项/依赖/关系/链接/附加/连接页面，高 36）在本地未渲染，属功能差异而非尺寸差异，随 P1 的编辑器工具条补齐。

### B.9 弹窗关闭行为（v1.11 修复记录）

“创建/编辑工作项”弹窗暴露两个关闭缺陷，均已修复并用浏览器逐项复测：

| 缺陷 | 现象 | 根因 | 修法 |
| --- | --- | --- | --- |
| 父项弹层点外部不关 | 打开「父项」搜索弹层后，点弹层以外的任何位置都不关闭，只能按 Esc | Base UI 1.8 `dialog/root/useDialogRoot.js` 的 outside-press 只在 `isTopmost && !disablePointerDismissal` 且同时存在 modal+backdrop 时生效，判定条件要求点击目标命中 backdrop 或其内部节点；两层嵌套 modal 各有一层 `.bg-backdrop`（计数 2），点击落在最外层 viewport，且页面有 15 个 `[inert]` 节点，判定始终不成立 | 应用层兜底：`parent-issues-list-modal.tsx` 用 `popupRef` + `document` 捕获阶段 `pointerdown` 监听，`!popup.contains(target)` 即 `handleClose()` |
| 右上角 X 不关（Esc 同样不关） | 点 X 无反应；按 Esc 也无反应 | X 是 `form.tsx` 内 `DialogCloseGroup` 的 `DialogClose`，而 `base.tsx` 外层 `<Dialog open={isOpen} disablePointerDismissal onOpenChange={() => {}}>` 把关闭请求吞掉 | 改为 `onOpenChange={(open) => { if (!open) handleClose(); }}`，保留 `disablePointerDismissal`（避免误点背景丢表单），让 X 与 Esc 共用同一条 `handleClose` 路径 |

结论（写入规范）：`Dialog` 的 `onOpenChange` 不得为空实现；`propel DialogContent` 虽支持 `discard` 属性（Escape／点外部／DialogClose 先弹二次确认），但本仓库无使用先例，统一走 `onOpenChange → handleClose` 更可控。嵌套弹层的“点外部关闭”不要依赖 Base UI 的 outside-press。

### B.10 P1 落地踩坑记录（v1.13）

| 现象 | 根因 | 修法／规避 |
| --- | --- | --- |
| 收件箱首次进入列表 404、新建返回 400／500 | `Intake` 行只在项目设置里打开 `intake_view` 时才创建；没有 `is_default` 的 Intake，列表与创建都无处挂载 | 后端加 `ensure_default_intake(slug, project_id)`（get-or-create `name="Intake", is_default=True`），用于 `IntakeViewSet.list`、`IntakeIssueViewSet.list/create` |
| 新建收件箱工作项在库中留下无 intake 关联的孤儿 triage 项 | 首次 POST 在 Intake 缺失时先建了 issue 再失败 | 由上面的 get-or-create 消除该路径；已产生的孤儿行用 `Issue.delete()`（软删）清理 |
| 保存项目模板 500：`AttributeError: 'RegexField' object has no attribute 'match'` | 颜色校验误写成 `serializers.RegexField(...)`，DRF 字段没有 `match` | 改为 `re.compile(r"^#[0-9a-fA-F]{6}$")` 并 `import re` |
| 「加入收藏夹」对项目页返回 404 | 页面收藏按 `entity_type="page"` 校验：带 `project_id` 走项目内页面，不带只认工作区级页面 | `WikiAddToFolderMenu` 增加 `projectId`，从 `page.project_ids[0]` 取；工作区页保持不传 |
| 命令面板「最近访问」里工作项标题为空、跳转多一跳 | `get_entity_model_and_serializer("issue")` 返回 `(Issue, None)`，`entity_data` 为 `null` | 新增 `IssueFavoriteLiteSerializer`（`id/name/project_id/sequence_id/project_identifier`），前端直接拼 `/browse/<标识>-<序号>`，省掉 `/projects/<id>/issues/<id>` 的二次重定向 |
| i18n 键总数与 `sync:check` 对不上、文案串到别的键 | 新增键的脚本把 `title/new/empty/empty_hint/toasts` 直接写在 `project_overview` 根层，覆盖了 `project_overview.title`（概览标题变成“附件”） | 键必须嵌在 `project_overview.attachments.*` 下；修正脚本会还原 `title`（中英）并移除误入根层的四个键 |
| PowerShell 无法用 `<<'PY'` heredoc 跑 Python | Windows 下没有 Bash heredoc | 用 `$code = @'...'@ \| python -`，或把脚本落盘再执行（`.dev/*.py` 已是此写法） |

### B.11 里程碑与发布踩坑记录（v1.14）

| 现象 | 根因 | 修法／规避 |
| --- | --- | --- |
| 侧栏给工作项挂了里程碑，刷新后又显示「未设置」 | `store/issue/issue-details/issue.store.ts` 的 `addIssueToStore` 是按固定字段白名单重建对象，新字段没进白名单就被丢掉（接口其实已返回） | 在白名单补 `calendar_id`／`milestone_id`／`release_id`；**新增工作项字段时必须同步改这里**，否则详情页永远读不到 |
| 原生 `<input type="date">` 用 `typeText` 提示 “typing target is no longer editable” | 名称输入触发重渲染，日期节点索引失效；且原生日期控件不接受普通键入 | 先取最新快照再操作；实测可用 `HTMLInputElement.prototype.value` setter + `input`/`change` 事件赋值（仅限测试驱动，业务代码仍用受控组件） |
| `SelectTrigger` 传 `prependIcon`／`label` 不生效或报类型错 | propel 0.9.7 的 `SelectTrigger` 只接受 `icon`、`placeholder`、`size`、`variant`、`width`，选中值由 Base UI `items` 自动渲染 | 用 `items={[{value,label}]}` + `icon={<X/>}`，不要自绘 label |
| `TextArea` 传 `resize="none"` 报 TS2322 | `resize` 属于 `TextAreaGroup` 而非 `TextArea` 叶子 | `<TextAreaGroup resize="none">` 包 `<TextArea size="xl" surface="field" autoResize maxRows={4}>` |
| i18n 出现 `Path conflict`（`milestones`／`releases`） | `common.json` 已有同名叶子键，不能再造同名命名空间根键 | 统一用 `project_milestones.*`／`project_releases.*`，并清掉误写的根键 |
| 发布页“发布于”少一天 | `renderFormattedDate` 内部 `getDate` 取字符串前 10 位（UTC 日历日），对时间戳会落到前一天 | 时间戳先 `new Date(value)` 再交给 `renderFormattedDate`，按本地时区渲染 |

---

## 19. 客户维度聚合视图方案

### 19.1 定位判断

客户要做成“以客户为锚点的横向聚合视图”，不是 CRM 台账。一个客户下挂它相关的项目、页面和独立 Wiki 页面，并把这些内容的工作项进度、最近更新、待关注项汇总到一页。这个定位决定三条设计约束：

1. 客户是**工作区级一级对象**，与项目平级，不做项目属性；
2. 客户不复制内容，只做**关联 + 聚合**，所有列表都是既有数据的视图；
3. 客户自身属性要窄：名称、描述、阶段等少量可编辑字段，其余信息由下挂内容产生。

不照搬线上 CRM 字段（合同金额、员工数、行业、收入等销售口径）。个人版没有销售流程，照搬只会得到一张常年为空的表。

### 19.2 信息架构

- 入口：侧栏 Work 分组内，“客户”与“项目”“Wiki”平级，路由 `/customers`、`/customers/{customerId}`。
- 列表页：客户名、下挂项目数、页面数、最近更新时间、阶段；按阶段筛选，名称检索走顶部命令搜索（§9.5），页面内不设搜索框。
- 详情页页签：`概览 | 项目 | 页面 | Wiki`，工作项统计并入概览，不单开页签。

| 页签 | 内容 | 数据来源 |
| --- | --- | --- |
| 概览 | 客户基础属性；项目卡片（工作项完成进度）；最近更新页面；活动时间线；需要关注（逾期工作项、30 天无更新页面） | Project、Issue、Page 聚合 |
| 项目 | 关联项目列表（复用项目卡片组件，含归档徽标） | `project.customer_id` |
| 页面 | 项目页面与独立 Wiki 页面统一列表，用类型徽标区分 | `page.customer_id` + 项目客户继承 |
| Wiki | 该客户关联 Wiki 页面的目录视图 + 标签筛选 | 统一 Wiki 数据源（§6） |

### 19.3 数据模型（推荐双可空外键）

| 变更 | 定义 |
| --- | --- |
| 新表 `customer` | `workspace_id`、`name`、`description`（富文本，可空）、`stage`（小枚举，可空）、`logo`（可空）、`created_by`、`created_at`、`updated_at`、`deleted_at` |
| `project.customer_id` | FK → customer，`null=True`，`on_delete=SET_NULL`，索引 `(workspace_id, customer_id)` |
| `page.customer_id` | FK → customer，`null=True`，`on_delete=SET_NULL` |
| 工作项 | 不新增列，按所属项目继承客户 |

取舍理由：

- 不用多态中间表（`customer + entity_type + entity_id`）：个人版只挂“项目”和“页面”两类实体，两个可空外键即可覆盖；多态表会让每次列表都要二次 JOIN 且失去外键约束。
- 不只靠项目继承：独立 Wiki 页面没有项目，必须能直接归客户。
- 工作项不加列：`issue` 是最大表，加列与回填成本高；统计走“项目 → 客户”的既有聚合路径。

页面归属规则（注意 `page.projects` 是多对多，走 `ProjectPage` 中间表，页面可挂多个项目）：

1. `page.customer_id` 有值 → 以此为准（显式优先）。
2. `page.customer_id` 为空，且页面只属于一个项目 → 读取时回退到该项目的客户（继承推导，只在聚合查询里做，不落库）。
3. 页面属于多个项目，或为独立 Wiki 页面（无项目）→ 不自动继承，必须显式指定客户，否则不归入任何客户视图。

这条规则让“页面”页签能同时展示“项目带出来的页面”和“跨项目的独立页”，也避免多项目页面被重复计入两个客户。

### 19.4 聚合接口

`GET /workspaces/{slug}/customers/{id}/overview/` 单次返回：

- `customer`：基础属性；
- `projects[]`：`id / name / logo / total_work_items / completed_work_items / updated_at / archived_at`；
- `pages[]`：`id / name / type(project|wiki) / project_id / project_name / updated_at`；
- `rollup`：`total / open / overdue / by_state`（按关联项目工作项去重合计）；
- `activity[]`：近 30 天的 IssueActivity 与页面更新时间合并。

实现约束：沿用附录 A.2 的“聚合查询独立设计”，分项查询后在 serializer 层拼装，不写跨表大 SQL；单客户内容量可控，不做分页以外的缓存设计。

### 19.5 权限、归档与删除

- 个人版：工作区 owner 全可见；多成员时按工作区成员 + 项目可见性过滤，不可见项目不进入客户视图，但客户对象本身可见。
- 项目归档：客户下项目保留并显示归档徽标，其页面仍可见（沿用 §6.5）。
- 删除客户：`SET_NULL`，项目与页面一律保留，不级联删除。
- 页面读取权限复用 §6 口径，客户视图只是筛选入口，不新增权限模型。

### 19.6 与既有章节的边界

| 章节 | 关系 |
| --- | --- |
| §6 统一 Wiki | 客户视图是 Wiki 的一个筛选维度，不新造页面容器；Wiki 仍是页面归属的主结构 |
| §9 项目概览 | 单项目纵向视图；客户详情是跨项目横向视图，两者不合并 |
| §7 模板库 | 客户详情页不做模板，避免范围膨胀 |

### 19.7 验收标准

1. 客户 A 挂 2 个项目、3 个项目页面、1 个独立 Wiki 页面，详情页四项计数与列表一致。
2. 独立 Wiki 页面在“页面/Wiki”页签可见，带 `Wiki` 类型徽标。
3. 项目归档后，客户下该项目带归档徽标，页面仍在列表中。
4. 删除客户后：项目与页面保留、`customer_id` 置空、客户不再出现在任何列表。
5. 客户工作项统计 = 所关联项目工作项去重合计，切换项目不重复计数。
6. 新建空客户：列表与详情均使用 Plane 规范空状态，不自绘插画。
7. 所有尺寸与组件复用项目卡片、列表行、属性栏既有规范（附录 B），不出现自造数值。

### 19.8 实施顺序

| 步骤 | 内容 | 依赖 |
| --- | --- | --- |
| 19-a | `customer` 模型 + `project/page` 外键 + 迁移（接在 0128 之后） | 无 |
| 19-b | 客户列表 + 创建/编辑（侧栏一级入口，走 Plane 现有 Modal 规范） | 19-a |
| 19-c | 客户详情四页签与聚合接口 | 19-a、19-b、§6 Wiki 数据源 |
| 19-d | 客户内工作项列表嵌入（可复用现有列表布局，默认只读展示） | 19-c |

其中 19-c 依赖 §6 的独立 Wiki 页面能力，若 Wiki 尚未落地，先交付“项目 + 页面（项目页）”两页签，Wiki 页签置空状态占位。

### 19.9 实现落地记录（v1.5）

19-a~19-d 已在本地仓库落地并实测通过，后续改动以本节为准复核现状。

**数据层**：`plane/db/models/customer.py`（`Customer`：workspace 外键、name、description、stage 四档、website、email、logo_props，`db_table="customers"`，`(workspace, name)` 索引）；`Project.customer`、`Page.customer` 均为可空 `SET_NULL` 外键；迁移 `0128_customer`，`migrations_lockfile.txt` 已同步为 `db: 0128_customer`。

**接口层**：`CustomerViewSet`（list／create／retrieve／partial_update／destroy，按 workspace 过滤，`projects_count`／`pages_count` 注解）＋ `GET /api/workspaces/<slug>/customers/<pk>/overview/`。overview 返回 `customer`、`projects`（含每个项目工作项总数／完成数）、`pages`（`type=project|wiki`）、`rollup`（total／completed／open／overdue）。删除客户时在 view 内同步把 `project.customer`、`page.customer` 置空，不依赖 celery worker（单用户安装可能不跑 worker）。

**页面归属规则（实现口径）**：页面显式挂 `page.customer` 时直接归属；未显式挂但只属于一个客户项目时，按“单项目继承”自动归属。页面的“项目页／独立页”归类自 v1.7 起直接读 `page.page_kind`（`project` 进项目页签，`wiki` 进 Wiki 页签），不再用“有无项目归属”推断。

**前端**：侧栏一级入口（`workspace.ts` 静态项 `customers`，`sidebar-item.tsx` 白名单 + `helper.tsx` 图标）；`/customers` 列表页（新建；本地搜索已在 v1.11 移除，检索改走顶部命令搜索，见 §9.5；空状态用 `assetKey="customer"`）；`/customers/:customerId` 详情页（头部：名称／阶段／网站／邮箱／编辑／删除；四页签 概览｜项目｜页面｜Wiki；概览含工作项四项统计、描述、关联项目）；客户内“关联项目”弹窗按差异 PATCH 项目 `customer` 字段，勾选即归属、取消即解绑。i18n 新增 `customer` 命名空间（22 语言 key 齐平，en＋zh-CN 为人工文案，其余语言先取英文）。

**与本章原方案的偏差**：①19-d 的“工作项列表嵌入”先落成“统计汇总 + 项目进度条（完成/总数）＋ 跳转项目工作项”，v1.6 已补一个只读“工作项”页签（见 §19.10），仍不嵌入可编辑的项目列表组件；②Wiki 页签的分类自 v1.7 起改用 `page_kind` 显式类型（见 §6.8）；③项目侧“客户”入口已在 v1.6 补齐（见 §19.10），归属动作两侧都能发起。

### 19.10 收尾三项实现记录（v1.6）

**① 项目设置 → 客户字段**：`apps/web/components/project/form.tsx` 在时区之后新增“客户”下拉（选项来自 `CustomerService.getCustomers`，含“未关联客户”空值项，`itemToStringLabel` 修掉 Base UI 下拉把 UUID 直接显示成值的老问题），提交时 `payload.customer = formData.customer ?? null` 显式带上——项目设置表单是字段白名单，不加进 `payload` 会出现“保存成功但库没变”。实测：选“未关联客户”保存后 `Project.customer_id` 变 `None`，再选回客户保存成功。

**② 甘特“显示子工作项”父子分层收纳**（附录 C.6 的落地）：

- 数据侧：`issue-filter-helper.store.ts` 的 `computedFilteredParams` 对 `layout=gantt` 追加 `sub_issue=true`。原因是不带这个参数时服务端 `filter_sub_issue_toggle` 会补 `parent__isnull=True`，接口只回父项，客户端根本拿不到子项可折叠。此改动只作用于甘特布局，列表/看板/表格的请求不变。
- 视图侧：`issues/issue-layouts/gantt/base-gantt-root.tsx` 新增派生函数 `getRootIssueIds`（把混在名单里的子项摘出去，只留顶层行起点）、`getChildIdsByParent`（从工作项映射补 `parentId → childIds[]`，按 `sort_order`、`sequence_id` 排序）、`getVisibleIssueIds`（父行永远在前，展开的父项紧跟子行）。未改动 `base-issues.store.ts` 的 `groupedIssueIds` 语义，因此不波及其他三种布局。
- 交互与样式：新增 `hierarchy-context.ts` 把 `showSubIssues / childIdsByParent / expandedParentIds / toggleExpandParent` 传给侧栏；`gantt-chart/sidebar/issues/sidebar.tsx` 在行首加 16px 展开位（`ChevronRightOutline`／`ChevronDownOutline`，`aria-expanded` + `common.expand`／`common.collapse`），子行 `pl-3` 缩进，行高仍取 `BLOCK_HEIGHT`，时间轴与侧栏共用同一份 `blockIds` 保证逐行对齐。
- 语义确认：开关关闭＝父行占位、子项收纳（点箭头逐个展开）；开关开启＝父子各自成行，顺序仍是父在前。展开状态是纯视图 state，不写库、不影响其他布局。

**③ 客户页只读工作项列表**：`CustomerOverviewEndpoint` 新增 `work_items`（该客户所有项目的工作项，`select_related(project, state)`，`target_date` 升序且空值置后，取前 100 条，字段含 `project_identifier`／`sequence_id`／`name`／`priority`／`target_date`／`state{group,name,color}`／`is_closed`）；同时把 overview 的 customer 换成带 `projects_count`／`pages_count` 注解的查询，避免详情页计数显示 0。前端 `customers/[customerId]/page.tsx` 在“概览”后插入“工作项”页签：状态色点 + `标识-序号 名称` + 目标日期，点击进 `/browse/<标识>-<序号>/` 的工作项详情；空状态用 `assetKey="work-item"`。i18n 补 `customer.tabs.work_items`、`customer.empty.work_items`、`customer.empty.work_items_hint` 三个键（29 命名空间 4124 keys，22 语言齐平，`sync:check` 全绿）。

**跨页缓存失效**：项目设置保存 `customer` 后，用 SWR 全局 `mutate` 过滤 `CUSTOMERS_<slug>` 与 `CUSTOMER_OVERVIEW_<slug>` 两类 key；客户页“关联项目”保存后同样失效 `CUSTOMERS_<slug>`。实测在设置页保存瞬间即触发新的 `GET /api/workspaces/<slug>/customers/`，随后从设置页回到列表，计数直接从「1 个项目」变「0 个项目」，无需手动刷新。

**验证记录**：三处均通过浏览器实测与数据库核对——项目客户字段往返保存、甘特折叠/展开（1 行 → 2 行缩进 → 折叠回 1 行）、客户页工作项页签跨项目展示并跳转详情。

---

## 20. 附录 C：进阶版差异全量核查（实测）

核查对象：线上进阶版工作区 `app.plane.so/fanfanfan`（Business 试用，Owner 视角）× 本地仓库 `D:\plane`（AGPL 社区版代码基线）。

### C.1 核查方法（三层对账）

1. **线上实读**：浏览器内逐页取 DOM 文本、导航 href、菜单项与开关状态；时间线布局做"开启/关闭"对照实验，观察侧栏行数与层级。
2. **本地代码**：只认三处源码——`apps/web/app/routes/*`（路由注册）、`packages/constants/src/settings/*`（设置项定义）、`apps/api/plane/db/models`（模型清单）。不认 `apps/web/build` 里的 chunk 文件名（旧产物会把已删功能显示成"存在"）。
3. **判定口径**：只有"线上有页面 + 本地无路由/无模型/无入口"才算缺口；同名同位置但实现不同（如日历布局）不算缺口。

### C.2 结构性根因（解释“为什么不止差一点”）

| 层 | 证据位置 | 事实 |
| --- | --- | --- |
| 路由 | `apps/web/app/routes/extended.ts` | `export const extendedRoutes: RouteConfigEntry[] = []`，进阶功能路由层整层为空 |
| 设置项 | `packages/constants/src/settings/workspace.ts` | `WORKSPACE_SETTINGS` 只有 general / members / export / webhooks 四项，`GROUPED_WORKSPACE_SETTINGS.FEATURES` 为空数组 |
| 数据模型 | `apps/api/plane/db/models`（31 个文件） | 无 customer / teamspace / initiative / milestone / release / project_update / worklog 模型；`intake.py`、`issue_type.py` 已存在 |

结论：本地缺的不是几个页面，而是整层进阶产品——工作区级业务对象、项目级扩展页、组织治理与计费，被同时从路由层和模型层剥离。任何"对齐线上"的工作都必须先补模型与路由，再做 UI，否则只能做空壳。

### C.3 工作区设置层差异（线上 17 项 vs 本地 4 项）

线上实测导航（href 均为 `/fanfanfan/settings/...`）：

| 分组 | 设置项 | 线上路径 | 线上实测内容 | 本地状态 | 处置 |
| --- | --- | --- | --- | --- | --- |
| 管理 | 常规 | `/settings` | 工作区名称、Logo、时区、默认语言 | 有 | — |
| 管理 | 账单与计划 | `/settings/billing` | Business 试用剩余天数、席位 | 无 | 不做（自建部署无订阅体系） |
| 管理 | 成员 | `/settings/members` | 成员与角色 | 有 | — |
| 功能 | 工作空间治理 | `/settings/governance` | 工作区级集中管理状态、工作流、自动化、模板；项目只可导入不可自建；提示"永久且不可撤销" | 无 | 不做（个人版裁剪，企业级集中管控） |
| 功能 | 项目 | `/settings/project-configuration` | 工作区级项目默认配置 | 部分（`settings/projects` 为单项目配置） | 随 P2 |
| 功能 | 团队空间 | `/settings/teamspaces` | 聚合团队项目，成员可访问其关联全部项目 | 无 | 不做（本仓库定位个人版，无组织/团队成员概念） |
| 功能 | 计划 | `/settings/initiatives` | 多项目与工作项归入同一目标、跟踪整体进度、带标签 | 无 | P2 |
| 功能 | 客户 | `/settings/customers` | 线上是 CRM 记录形态：客户名称、描述、电子邮件、网站、员工、行业、阶段、合同状态、收入 + 自定义属性，把客户请求关联到工作项并汇总状态 | 无 | **P0，但不照搬**：按 §20 重构为"客户维度聚合视图"，客户是聚合锚点，挂项目、页面、Wiki 与工作项统计 |
| 功能 | 发布 | `/settings/releases` | 项目工作归入发布，未发布/已发布/已取消 + 发布标签 | 已实现 `Release`（v1.14） | 已完成（§11.7.1） |
| 功能 | 工作日志 | `/settings/worklogs` | 按 Users / 项目 / 日期范围查看并下载工时表；工作项侧记录时间 | 无 | 不做（多人统计口径，§3.2） |
| 功能 | 模板 | `/settings/templates` | 工作项、页面、项目模板，"创建模板"入口 | 无 | P0-3（§7 已规划） |
| Wiki | 常规 / 页面标签 | `/settings/wiki`、`/settings/page-labels` | Wiki 模块设置与页面标签（用于页面分类筛选） | 页面标签已有（v1.15，§11.7.2）；`/settings/wiki` 常规设置未建 | 页面标签已完成；Wiki 常规设置后续评估 |
| Plane AI | 常规 / 智能体 / 记忆 / 连接 | `/settings/plane-intelligence` 及 `/agents`、`/memory`、`/connections` | 模型接入、智能体、记忆、外部连接 | 无 | P0-4 仅占位 4 页 |
| 开发者 | 集成 | `/settings/integrations` | 第三方集成配置 | 有（v1.15 补常量与头部，§11.7.2） | 已完成 |
| 开发者 | 导入 | `/settings/imports` | 工作区导入（本地后端 `importer` 模型已在） | 有（v1.15，§11.7.2）；项目设置同步补「导入」入口 | 已完成 |
| 开发者 | 导出 | `/settings/exports` | 导出记录 | 通用 CSV／JSON／XLSX 已有；MS Project XML 待实施 | P3：新增 MSPDI XML 单方向导出（§21） |
| 开发者 | 身份 | `/settings/identity` | 身份 / SSO 从个人设置提升到工作区设置 | 无（本地在个人设置） | P2 |
| 开发者 | Webhooks | `/settings/webhooks` | Webhook 列表 | 有 | — |
| 开发者 | API 令牌 | `/settings/access-tokens` | 工作区级令牌 | 本地在个人设置 `/settings/profile/api-tokens` | 保持现状 |

### C.4 项目级差异（线上 8 项导航 vs 本地 7 项）

线上项目导航实测顺序：概览 → 工作项 → 周期 → 模块 → 发布 → 视图 → 页面 → Intake。

| 项目页 | 线上实测 | 本地 | 处置 |
| --- | --- | --- | --- |
| 概览 `/overview` | 封面 + 项目名 + 「概览／里程碑」切换；发布更新（状态、健康度）；工作流卡（本周已关闭、新增、未完成、超 30 天）；活动周期；最新动态；需要关注（阻塞、逾期、无负责人、长期无更新）；活动流 | 概览已建；里程碑/发布改为独立项目页 | P0-2 已落地；「概览／里程碑」页签未启用，入口走项目导航（§11.7.1） |
| 里程碑 | 线上为概览内二级视图；本地 v1.14 起为独立项目页 + 工作项字段 | 已实现 `Milestone` | 已完成（§11.7.1）；不做页签切换 |
| 工作项 | 布局页签：列表 / 看板 / 日历 / 表格 / 时间线 | 一致（含日历布局） | 不构成差异 |
| 周期、模块、视图、页面 | 有 | 有 | — |
| 发布 `/releases` | 未发布／已发布／已取消三态 + 添加发布 + 发布标签 | 无 | P2 |
| Intake `/intake` | Intake source + Add work item + 未处理／已处理页签 + 筛选 + 列表/详情双栏 | 无前端页面（后端 `intake.py` 已在） | P1，只补前端 |
| 日历 `/calendars` | 线上无此项目级导航（日历只是工作项的一个布局） | 本地自建 | 本地增强，文档保留说明，勿在后续对齐中误删 |

### C.5 布局与交互差异（甘特 / 时间线）

实测对照（线上 Orange 项目：父工作项"我的"、子工作项"1111"）：

| 观察点 | 线上 | 本地 |
| --- | --- | --- |
| 显示菜单结构 | 「显示属性」= ID、工作项类型；「排序方式」= 创建时间；「显示子工作项」 | 只有「显示子工作项」「显示空分组」两项（`extra-options.tsx`） |
| 开关为开 | 侧栏 2 行，父与子各自成行 | 数据齐全时 2 行，一致 |
| 开关为关 | 侧栏 1 行（父行），父行左侧有展开箭头，子项归入父项下、默认折叠可展开 | 子项直接消失，父行无箭头 |
| 侧栏渲染模型 | 父子层级 + 折叠态 | 扁平渲染（`gantt-chart/sidebar/issues/sidebar.tsx` 直接 `blockIds.map`） |

> v1.16 补充：新版 Timeline 还包含 FS／SS／FF 前后置关系、连接点拖放、蓝／红冲突线和日期级联。本地已有关系模型、API 与 `enableDependency` 骨架，但连线、拖放和级联均未完成，列为 P3，详见 §21；不得把现有开关视为功能已交付。

本地根因两处：

1. `apps/web/store/issue/helpers/base-issues.store.ts`：`const isShowWorkItemsEnabled = displayFilters?.sub_issue ?? false;`，在 ADD 分支 `if (isSubIssue && !isShowWorkItemsEnabled) continue;`——关闭时直接把子项跳过，不写入 `groupedIssueIds`。
2. 甘特侧栏无层级：`base-gantt-root.tsx` 只取 `issues.groupedIssueIds[ALL_ISSUES]` 平铺下传，sidebar 逐行渲染，没有 parent/child 关系与展开状态。

### C.6 “显示子工作项”的目标语义与改造路径

先把语义定死，避免改错方向：

- **开**：子工作项是列表一等行，与父行同级，各自成行。
- **关**：子工作项不再是顶层行，但**不消失**——归到父行之下，父行带折叠箭头，默认折叠，展开可见；甘特条按同一层级绘制。
- 即"关"是**分层收纳**，不是**过滤删除**。

落地三处，缺一不可：

1. **列表构造**：`sub_issue=false` 时保留子项 id，另建 `Record<parentId, childId[]>` 供渲染层使用；顶层行只放父项。
2. **甘特侧栏**：按父子分组渲染（父行 + 可折叠子行），缩进与箭头复用列表布局既有子工作项折叠组件尺寸，不自绘。
3. **显示菜单**：补齐「显示属性」（ID、工作项类型）与「排序方式」两个分组，沿用 `MenuCheckboxItem` + `MenuSeparator` 结构。

建议先在甘特层做派生列表（在 `base-gantt-root` 内构造父/子分组），验证与线上一致后再评估是否下沉到 store。直接改 `base-issues.store.ts` 会同时影响列表、看板、表格、甘特四种布局，并会波及本次已完成的日历与甘特底纹改造。

**落地状态（v1.6）**：已实现且实测通过，实现口径偏离了本节 1、2 两点的数据来源——因为服务端 `sub_issue=false` 时会补 `parent__isnull=True`，客户端拿不到子项，“保留子项 id”无从谈起。改为甘特布局请求时独占追加 `sub_issue=true`（只影响甘特），在 `base-gantt-root` 内从工作项映射派生父子层级；侧栏箭头与缩进按既有 16px 展开位 + `BLOCK_HEIGHT` 行高实现。第 3 点“显示属性/排序方式”在 `ISSUE_DISPLAY_FILTERS_BY_PAGE.issues.gantt_chart` 中原本已声明（`display_properties: ["key","issue_type"]`、`order_by` 五档），无需新增。详见 §19.10 ②。

### C.7 优先级修正

**P0（原计划，按实测补细节）**：统一壳层与导航；统一 Wiki（补页面标签、Wiki 设置）；项目概览（补里程碑视图、发布更新、需要关注）；模板库（工作项/页面模板 + 创建模板入口）；AI 占位（含 Plane AI 四页占位）。

**P1（本次核查新增）**：甘特父子层级收纳（C.6）；显示菜单分组结构；Intake 前端页面。工作日志/工时属多人统计口径，已按 §3.2 排除。

**P2（后置、可选）**：计划、发布、里程碑（发布／里程碑 v1.14 已完成，见 §11.7.1）、导入（v1.15 已完成，见 §11.7.2）；集成入口常量对齐已于 v1.15 完成。

**P3（v1.16 新增，已评估待实施）**：甘特前后置关系与拖拽连线 → 日期级联与跨项目事务保存 → MS Project XML 导出，详见 §11.8 与 §21。

**不做（个人版裁剪）**：团队空间（无组织成员概念）、账单与计划（自建部署无订阅）、工作空间治理（线上明确永久不可撤销，且属企业级集中管控）、身份/SSO、开发者平台。

**P0（本次新增，与 §19 同批）**：客户维度聚合视图——客户列表 + 客户详情（项目／页面／Wiki／工作项统计四向汇总）。

---

**建议第一批实施顺序：统一应用壳层与导航 → 统一 Wiki → 项目概览基础版 → 全局模板库基础版 → AI 占位入口。**

**第二批优先顺序：Intake 前端补齐 → 项目模板 → 项目更新与健康度。**

**v1.1 执行门槛结论：附录 A 的 6 项前置已全部给出可执行决策，附录 B 已提供线上实测尺寸基准，无待拍板项。P0-0 可立即开工；P0-1 至 P0-3 在 0128 迁移落库后按序开工。**

**v1.2 补充结论：创建/编辑工作项弹窗已按线上实测重做尺寸（1000×561 vs 线上 1000×563），宽度、字号、行高、控件高度全部对齐，残余差异仅 4px 级计位误差。**

**v1.3 差异核查结论：本地与线上差的不只是甘特一处。工作区设置缺 13 项（线上 17 项、本地 4 项），项目导航缺 3 项（概览、发布、Intake），甘特缺父子层级收纳；根因是 `extendedRoutes` 为空、`GROUPED_WORKSPACE_SETTINGS.FEATURES` 为空、模型层无 customer/teamspace/initiative/milestone/release/project_update/worklog。甘特"关闭显示子工作项"的正确语义是分层收纳而非过滤删除，改造需同时动列表构造、侧栏层级与显示菜单，且应先在甘特层做派生，不下沉到全局 store。**

**v1.5 客户落地结论：客户维度聚合视图已从方案变成可用功能——侧栏一级“客户”入口、列表页新建/搜索、详情页“概览｜项目｜页面｜Wiki”四页签、按客户汇总的工作项四项统计、以及从客户页反向关联/解绑项目的闭环全部实测通过。页面归属走“显式挂载优先、单项目继承兜底、其余判为 Wiki”三档规则，因此当前无需项目侧改造即可正确汇总；后续只需等 `page_kind` 落地把 Wiki 判定从推断换成显式类型。**

**v1.6 收尾结论：三项遗留收尾全部落地。①项目设置补上“客户”选择器，与客户侧“关联项目”形成双向可维护的归属入口；②甘特“显示子工作项”从“过滤不显示”改为“父子分层收纳”——关闭时父行占位并带展开箭头、展开后子行缩进跟随，开启时父子各自成行且始终父在前，数据侧由甘特布局独占请求 `sub_issue=true` 拿到子项、视图层再派生行列表，未下沉改动全局工作项 store；③客户详情新增只读“工作项”页签，跨项目汇总展示（标识-序号、名称、状态色点、目标日期，点击进入工作项详情）。以 `sub_issue` 为界，甘特内部折叠状态是纯视图行为，不写库、不影响其他布局。归属变更（项目设置改客户、客户页关联项目）会跨页失效客户列表与客户详情的快照，不再需要手动刷新。**

**v1.7 Wiki 结论：统一 Wiki 从方案变成可用功能。`Page.page_kind` 让“独立页面”与“项目页面”第一次有了显式类型，工作区级接口把两类内容汇到一处；列表页四态页签＋来源/归档徽标解决了“页面散落在项目里找不到”的问题（页签内的本地搜索已在 v1.11 收敛到顶部命令搜索，见 §9.5），独立页面由此获得 `/wiki/<pageId>/` 这一工作区级入口，与项目页面原有的编辑器路由并行不冲突。归档/恢复走页签级别的语义（默认视图只见未归档），符合 §6.5。当轮遗留的“独立页面正文只读”已在 v1.8 解决。**

**v1.8 Wiki 结论：独立页面正文可编辑，统一 Wiki 闭环。做法不是另起编辑器，而是把项目页面的编辑器原样复用——`EPageStoreType.WORKSPACE` ＋ `WorkspacePage`（继承 `BasePage`，注入工作区级 service 与工作区权限）＋ `WorkspacePageStore`，`PageRoot` 与 `DocumentEditor` 一行未改，说明当初把 store 类型做成透传参数是对的。配套把工作区页面资源补齐到与项目页面资源同构：改名、锁定、可见性、描述（GET 二进制／PATCH 文档）、版本列表与详情、创建副本、归档/恢复、删除（须先归档）。实测覆盖：正文输入后 2 秒去抖 PATCH 落库并刷新仍在、标题 reaction PATCH、创建副本（新页 `page_kind=wiki` 且父级与归档为空）、设为私密/公开、归档后转只读且菜单出现删除、恢复后回到可编辑、删除后跳回列表。顺带修掉两个后端缺陷：`WorkspacePageVersionEndpoint` 误用 `as_view(action_map)` 导致整个 URLconf 无法导入；`unarchive_archive_page_and_descendants` 的递归裸 SQL 直绑 `UUID` 对象，在 SQLite 下归档/恢复必崩——改为 ORM 逐层展开后代再批量 `update`，两种数据库都成立，项目页归档同步受益。收尾又补了一处时序缺陷：页面详情开了 `revalidateOnFocus`，若在归档/锁定/改可见性之后仍有旧请求在飞，响应会把状态写回 store，导致徽标与只读态滞后；在四类写操作成功后按 `key.endsWith("_<pageId>")` 过滤做一次详情 `revalidate`，最后一次读即权威，400ms 内读 DOM 已正确。**

**v1.9 Wiki 结论：列表从“能看见”升级为“能操作”。关键决定是不自造表格，而是让每行成为 workspace page store 里的页面实例——于是 `FavoriteStar`、`PageActions` 菜单、右键菜单、归档/删除确认弹窗、可见性图标全部天然继承项目页面的行为，行与详情页共用同一套操作语义，只有排布是自己写的。为此补了 `fetchPagesList`：只回写列表级字段，绝不回写 `description_html`，避免把正在编辑的正文冲掉；层级与分组仍由接口返回的原始行计算，不依赖 store。后端把聚合接口补成可筛选集合：`favorites`、`sort`（白名单正反向）、`UserFavorite` 子查询 annotate 的 `is_favorite`、`updated_by`／`updated_by_detail`，排序统一 `-is_favorite` 优先。四个实测缺陷值得记住：① 行内归档/收藏只改 store，列表是另一份 SWR 数据，归档后该行仍留在“全部”——补 `WIKI_PAGES` 前缀的 `revalidate`；② 收藏校验原本只认项目成员，独立页面必然 500，工作区收藏列表也用 `~Q(entity_type="page")` 把它过滤掉，改为按工作区成员＋页面可见性校验，并修正侧栏收藏项对无项目页面的跳转；③ `is_favorite` 直接写进 DRF `fields` 会被当成模型字段，列表直接 500，必须显式声明 `BooleanField(read_only=True)`；④ 列表行自带 `description_html` 快照，整体 hydrate 会覆盖正在编辑的正文。浏览器实测：项目筛选只剩目标项目、分组与平铺切换、三种排序键配升降序、星标翻黄且“只看收藏”只留一条、三层子页按 16px 逐级缩进、父行折叠后子树消失且箭头与无障碍名称翻转、行内归档后该行立即消失（子页升级为根）、从“已归档”恢复后该页签立即清空、侧栏收藏项直达 `/wiki/<id>/`。**
**v1.10 项目概览结论：概览页从「线上有、本地无」变成可用页面，且是单请求驱动。** 后端新增一个聚合端点，把项目元信息、四项状态计数、活动周期、四类需要关注、最近 20 条活动、六项实体计数和成员一次性返回（28 条 SQL，热请求 60~72ms），页面因此只有一个加载态，不会出现六个区块各自转圈。取舍有三处值得记：① `Project` 本身没有起止日期，项目周期取工作项 `Min(start_date)`／`Max(target_date)`，没有工作项时显示“—”，不臆造字段；② 需要关注按 `blocked → overdue → unassigned_high → stale` 固定顺序、跨桶去重，每桶只给 5 条预览，全为 0 时整块退化成一句空状态，不渲染空表；③ 活动周期用 `start_date__date__lte` 比较日期，首版直接拿 `date` 与 tz-aware 字段比会刷 naive datetime 警告。前端按线上实测复刻：标题 24px/600/29px、区块标题 14px/500、主列 713px、右栏 296px、属性行 32px、左内边距 40px，全部用 DOM 几何取值核对而非目测；计数与预览行都能点进对应列表或工作项。首版踩到两个“看得见的坑”：本仓库没有 `text-sm`／`text-2xl` 这类工具类，误用后标题静默退回 16px，已统一换成 propel 的语义字号并写进附录 B.6；`common.lead`／`common.target_date` 不在 `common` 块里，取键会把键名原样吐到界面上，改为既有页面同样的 `t("lead")`／`t("target_date")` 写法。实测把一条工作项改成逾期、一条置为高优先级无负责人后，两个桶立刻出数并给出可点链接，还原后回到空状态，测试数据已清理。

---

## 21. MS Project 导出与甘特前后置关系方案

> 本章为 v1.16 新增的技术评估与实施设计。两项均为**已评估、待实施**，当前未修改功能代码、未生成 MS Project 文件、未进行甘特依赖浏览器验收。阶段安排见 §11.8，验收硬门槛见 §14.9。
>
> **v1.18 适用优先级：** §22 与 §23 是后续实施的权威口径。§21.3 的“无项目根任务／Cycle 不进 WBS”、§21.6 的“Cycle 与 WBS 正交”、§21.13.3 的“只用工作项标识输入”以及 §21.13.4 的“Lag 不支持”均已被新需求取代，只保留为决策历史，不再用于开发或验收。其余导出、权限、事务和测试规则继续有效。
>
> **v1.19 最终技术路线：** §24 为最高优先级。§21.1 的“无独立排期引擎”、§21.8 的“复用 IssueRelation”和 §21.10 的“自然日最小位移级联”均为历史口径；排期依赖使用独立模型，工作日与 Lag 由 MPXJ 计算，自动任务执行全计划 CPM，Plane 以手动模式和 `dry_run` 防止意外改期。

### 21.1 目标、结论与边界

| 方案 | 可行性 | 改造量 | 结论 |
| --- | --- | --- | --- |
| 工作项导出匹配 Microsoft Project | 高 | 中 | 新增 Microsoft Project XML Data Interchange（MSPDI，`.xml`）单方向导出，复用现有异步导出、ZIP、历史和认证下载 |
| 甘特前后置关系与拖拽连线 | 高 | 中高 | 复用 `IssueRelation` 与既有关系 API，主要补前端类型、SVG 连线、拖放、冲突状态和日期级联 |

本期边界明确如下：

1. 导出只做 **Plane → Microsoft Project XML**，不直接生成 `.mpp`，不做 XML 回导、双向同步或冲突合并。
2. 甘特只实现 FS／SS／FF 三类依赖，不新增 SF、滞后时间（Lag）、关键路径和独立自动排程引擎。
3. 创建或删除关系本身不修改日期、状态或完成度；日期联动只发生在甘特条形图的移动／缩放操作中。
4. 模块、项目等非工作项甘特不开放依赖；工作项时间线沿用现有权限和归档只读规则。
5. 不引入工时、工作日志、资源工时统计或“人×项目×时间段”报表，继续遵守 §3.2。

### 21.2 当前仓库基础与差距

| 层 | 已有基础 | 尚未形成的能力 |
| --- | --- | --- |
| 导出任务 | `bgtasks/export_task.py` 已查询有权限的工作项，预取标签、周期、模块、负责人、链接、评论、双向关系和父项，按项目或合并导出 ZIP | 没有 MS Project／MSPDI formatter，也没有任务 UID、大纲、资源分配和日历的专用映射 |
| 通用导出器 | `utils/porters/exporter.py` 注册 CSV／JSON／XLSX；`IssueExportSerializer` 已含项目、标识、父子关系、日期、状态、优先级、负责人及关系 | 通用序列化结果不等于 MS Project 可识别的任务结构，需要专用 XML builder |
| 导出界面 | `/settings/exports`、格式选择、历史记录和下载均已存在 | 格式常量、历史标签、提示语和下载显示未覆盖 `msproject_xml` |
| 关系模型 | `IssueRelationChoices` 已含 `blocked_by`、`start_before`、`finish_before` 等；`IssueRelation` 对同向活动关系有唯一约束 | 缺自关联与双向任意关系互斥校验；`ignore_conflicts=True` 下重复请求可能返回空响应，需要明确业务反馈 |
| 关系 API | `IssueRelationViewSet` 支持列表、创建、删除，允许同工作区跨项目关系，并校验 URL 中工作项与项目绑定 | 写入约束仍需服务端补齐；跨项目日期批量保存不能复用单项目接口 |
| 前端关系层 | `IssueRelationService`、`IssueRelationStore` 已可读写；甘特查询在功能开关开启时可展开双向关系 | `TIssueRelationTypes`、`REVERSE_RELATIONS` 和详情选项缺 start／finish 类型；`ENABLE_ISSUE_DEPENDENCIES=false` |
| 甘特组件 | `enableDependency` 已从 `BaseGanttRoot` 透传到块组件，日期移动／缩放和批量日期更新骨架已有 | `ChartDraggable` 未消费开关；`getIsCurrentDependencyDragging()` 固定返回 `false`；没有连线、端口、拖放、删除和级联实现 |

结论：导出链路可复用，甘特也有预留骨架，但**不能只打开开关就宣称支持依赖**。

### 21.3 导出单位、任务大纲与 WBS 编码

**先区分四个概念，禁止再混用：**

| 概念 | 来源 | 是否决定 MS Project 任务层级 |
| --- | --- | --- |
| Plane 父子关系 | `Issue.parent_id` 的完整祖先链 | 是，是导出大纲的唯一业务来源 |
| MS Project 大纲 | Tasks 的先后顺序＋`OutlineLevel`＋`OutlineNumber` | 是，必须与父子树一致 |
| 默认 WBS 结构码 | 导出时按大纲位置生成的 `1`、`1.1`、`1.2.1` | 本身不决定层级，只反映该次导出的大纲快照 |
| 受控业务 WBS | 例如 `M071.EVT.001`，需要独立编码规则、唯一性、变更与基线管理 | 否；不能由工作项序号、周期或导出顺序冒充 |

**导出单位：一个 Plane 项目生成一个 MS Project XML。** 选择多个项目时，分别生成 XML 后统一打包 ZIP，不生成多项目合并 XML。这样 WBS 在项目内解释，避免合并文件引入虚拟项目节点后改变所有工作项的层级和编码。单项目文件不额外制造“项目根任务”；MS Project 自身的项目摘要不占 Plane 工作项 WBS。

**默认 WBS 算法：**

1. 在单个项目的导出集合中，根工作项是没有 `parent_id`，或父项因归档／筛选等原因不在本次集合内的工作项。
2. 根工作项和每一组兄弟工作项统一按 `sort_order ASC → sequence_id ASC → id ASC` 排序，保证同一数据快照的结果可重复。
3. 对任务树做深度优先先序遍历。根节点依次为 `1`、`2`、`3`；子节点在父节点编码后追加兄弟序号，如 `1.1`、`1.2`、`1.2.1`。
4. `OutlineNumber` 与默认 `WBS` 都使用该结构码；`OutlineLevel` 从 1 开始，每向下一层加 1。Tasks 的 XML 顺序必须与先序遍历一致，不能只填写编码而让任务物理顺序乱序。
5. `UID`／`ID` 是文件内技术标识，工作项 `sequence_id` 是 Plane 业务标识，两者都不是 WBS，也不能参与层级计算。
6. WBS 是**导出快照**，新增、删除或调整兄弟顺序后可能重新编号。稳定追溯始终使用自定义字段 `PlaneWorkItemId`（UUID）与 `PlaneWorkItemKey`（如 `M071-19`），不能承诺 WBS 永久稳定。

示例：

| WBS / OutlineNumber | OutlineLevel | 工作项 | Cycle 自定义字段 |
| --- | --- | --- | --- |
| `1` | 1 | `M071-12 EVT 整机测试` | `EVT` |
| `1.1` | 2 | `M071-18 制定测试计划` | `Sprint 24` |
| `1.2` | 2 | `M071-19 可靠性试验` | `Sprint 25` |
| `1.2.1` | 3 | `M071-20 高温试验` | `Sprint 25` |
| `2` | 1 | `M071-30 试产准备` | `PVT` |

即便父子工作项属于不同 Cycle，仍保持父子 WBS；Cycle 不改变节点位置。

**异常与边界：**

- 父项未进入导出集合：子项挂到最近的已导出祖先；没有已导出祖先时提升为根，并记录原始父项，不能复制或虚构父任务。
- 父链存在环、父项跨项目或数据无法解析：导出失败并列出问题工作项，不能静默猜层级。
- 当前甘特前端只展开根节点的直接子行，但 XML 导出不得继承这个两层展示限制，必须递归完整 `parent` 链。
- 只有实际拥有已导出子项的节点才设置 `Summary=1`；不能只看数据库 `sub_issues_count`。
- 父工作项成为 Summary 后，MS Project 的开始／完成日期和完成度按子任务汇总。Plane 父项原有日期、状态和负责人另存自定义字段；若与子任务汇总不一致，进入差异报告，不宣称两种口径天然相同。
- 若需要 `M071.EVT.001` 这类长期稳定、受评审和基线控制的业务 WBS，应另立 WBS 节点／编码模型及变更规则；不属于“增加 XML formatter”能顺带解决的范围。

### 21.4 MS Project XML 文件结构

导出的 XML 根对象使用 Microsoft Project XML Data Interchange 结构，至少包含：

- `Project`：文件名、标题、创建时间、默认日历、日历集合；
- `Tasks`：工作项、项目摘要任务、里程碑任务及各自的大纲和依赖；
- `Resources`：去重后的负责人；
- `Assignments`：工作项与负责人的多对多分配；
- `ExtendedAttributes`：Plane 专有字段的可读名称与值。

MS Project 的 `Task.UID` 使用本次文件内稳定且唯一的整数，不能直接塞入 Plane UUID。Plane UUID 另存自定义字段，便于追溯。任务默认按手工计划导出，避免打开文件后因自动排程静默改写 Plane 日期；具体兼容性以目标 MS Project Desktop 版本实测为准。

### 21.5 工作项字段映射

| Plane 字段／对象 | MS Project XML | 口径 |
| --- | --- | --- |
| 工作项 | `Task` | `Name` 使用“项目标识-序号 工作项名称” |
| `Issue.id` | 自定义字段 `PlaneWorkItemId` | 保存原始 UUID，便于审计 |
| `project_id` | 顶层项目摘要任务／自定义字段 | 合并导出时按项目分组，不平铺所有项目 |
| `parent_id` | Tasks 顺序＋`OutlineLevel`＋`OutlineNumber`＋`Summary` | 按 §21.3 的完整父子树生成；默认 `WBS` 等于结构码，周期和模块不参与 |
| `start_date` | `Start` | 使用项目日历时区的本地时间，不直接做 UTC 日期转换 |
| `target_date` | `Finish` | 与 Start 一起形成持续时间和甘特条 |
| 状态为 completed 组 | `PercentComplete=100` | 其他状态为 0；进行中不虚构 50% |
| 状态名称 | 自定义字段 `PlaneState` | 保留 Plane 原始状态，不只依赖完成百分比 |
| `priority` | `Priority` | urgent／high／medium／low 映射 1000／750／500／250；none 映射 500 |
| `assignees` | `Resources`＋`Assignments` | 每个负责人一条 Assignment；资源按用户去重 |
| `description_html` | `Notes` | 转纯文本，不把 HTML 标签直接写入备注 |
| 标签、模块、周期 | 自定义文本字段 | 多值以统一分隔符连接 |
| `milestone` | 自定义字段 `PlaneMilestone` | 首版只保留归属，不额外插入里程碑任务，避免虚拟节点改变工作项 WBS；真实里程碑任务视图另行设计 |
| `release` | 自定义字段 `PlaneRelease` | 第一阶段保留归属，不将发布日期改写为任务日期 |
| 工作项 URL | `HyperlinkAddress` | 从 MS Project 返回 Plane 详情 |

缺少开始或目标日期时不自动推算，也不拿创建时间补齐；此类任务进入导出摘要中的“未排期”计数。评论、附件二进制和活动时间线第一阶段不写入 Notes，避免文件体积和敏感信息范围无序扩大。

### 21.6 依赖、周期、日历与多项目规则

依赖映射如下：

| Plane 关系 | MS Project `PredecessorLink.Type` | 说明 |
| --- | --- | --- |
| `blocking`／`blocked_by` | FS（Finish-to-Start） | 前置完成后，后置才能开始 |
| `start_before`／`start_after` | SS（Start-to-Start） | 两侧使用开始日期 |
| `finish_before`／`finish_after` | FF（Finish-to-Finish） | 两侧使用目标／完成日期 |
| `relates_to`／`duplicate` | 不生成计划依赖 | 可保留为备注，不参与排程 |

第一阶段 `LinkLag=0`，不生成 SF，也不从日期差反推 Lag。只导出关系双方均在同一 XML 内的链接；目标未导出、无权限、已删除或拆到另一文件时，跳过并进入报告，禁止生成指向不存在 UID 的链接。

**Cycle 与 WBS 完全正交：** `Cycle` 是项目内的时间盒，`CycleIssue` 是工作项关联，不是工作项父节点；数据层还允许同一工作项关联多个 Cycle。因此：

1. Cycle 不生成 Summary Task，不产生 `OutlineLevel`，不进入 WBS 段码。
2. 周期名称、ID、开始／结束日期写入任务自定义字段；多周期全部保留，不擅自选择“第一个周期”。
3. 周期日期不改写工作项 Start／Finish，也不负责 Summary 日期汇总。
4. 父子工作项即使挂在不同 Cycle，也保持原父子树；不能为了按周期分组而复制任务，否则 UID、依赖和完成度会重复。
5. 如果业务真正需要“项目 → EVT／DVT／PVT 阶段 → 工作项”的 WBS，应显式建立阶段／WBS 节点模型，或先用父工作项表达阶段；系统不得根据 Cycle 名称猜测阶段。未来可做“按 Cycle 分组的计划视图”，但它是另一种报表分组，不是本版权威 WBS。

日历映射沿用现有 `ProjectCalendar` 与 `ProjectCalendarException`：

1. 每个项目日历生成一个 MS Project `Calendar`，`working_days` 映射周工作规则，节假日与调休映射日期例外。
2. 工作项未指定日历时使用项目默认日历；指定 `calendar_id` 时使用对应任务日历。
3. 当前模型只有工作日，没有每日工作时段；导出默认采用 08:00～17:00、8 小时工作日，并在文档中明确该假设。
4. `Duration` 根据起止日期与映射日历计算，不能简单把自然日差当作工作时长。
5. 日期时间按项目日历时区输出，避免此前发布日期曾出现的“UTC 少一天”问题（附录 B.11）。

多项目选择时始终按“一个项目一个 XML”生成，再统一 ZIP；不做合并 XML，因此不会改变任何项目的 WBS 根节点和 OutlineLevel。跨项目依赖因双方不可能同时位于同一项目 XML 内，第一阶段一律进入跳过报告，不生成外部项目引用。

### 21.7 导出实现位置与改造步骤

1. **XML 生成器**：新增只写的 `MSProjectXMLFormatter`／builder，集中处理 UID 分配、任务树、资源去重、Assignment、日历和 XML 转义；不为满足通用接口而伪造导入 `decode` 能力。
2. **导出查询**：在 `issue_export_task.py` 补齐状态分组、项目日历时区、负责人详情、里程碑／发布名称和双向关系；使用预取避免 N+1。
3. **格式注册**：在 `DataExporter`、`ExportIssuesEndpoint`、`ExporterHistory.provider` 登记 `msproject_xml`；Django choices 变化按仓库规则生成迁移并更新迁移锁文件。
4. **前端入口**：`packages/constants/src/workspace.ts` 的 `EXPORTERS_LIST` 增加新格式；导出弹窗、历史列、toast 与下载文案统一使用 22 语言 key。
5. **文件交付**：沿用现有导出历史、ZIP 和认证下载，不另建公开静态地址。
6. **兼容验收**：生成覆盖层级、单／双日期、多人、三种依赖、日历例外和多项目的固定样本；以真实 MS Project Desktop 打开后的结果作为最终验收。

预估 4～6 个开发日，不含 `.mpp`、回导和双向同步。

### 21.8 甘特关系语义与存储方向

目标行为对齐 Plane 官方 Timeline Dependencies：从条形图左右连接点拖到另一条的左半区或右半区，连接两端决定类型；正常连线为蓝色，日期冲突为红色，箭头指向后置工作项。官方参考已登记于 §16。

| 操作 | 类型 | 前置项显示 | 后置项显示 | 冲突条件 |
| --- | --- | --- | --- | --- |
| 第一项右端 → 第二项左半区 | FS | Blocking | Blocked by | 第二项开始日期 **早于或等于** 第一项目标日期 |
| 第一项左端 → 第二项左半区 | SS | Starts before | Starts after | 第二项开始日期早于第一项开始日期 |
| 第一项右端 → 第二项右半区 | FF | Finishes before | Finishes after | 第二项目标日期早于第一项目标日期 |

存储不再建表，统一复用 `IssueRelation`：

- FS：从第一项 A 向第二项 B 创建 `blocking`，实际存储为 `(issue=B, related_issue=A, relation_type=blocked_by)`，表示 B 被 A 阻塞；
- SS：存储 `(issue=A, related_issue=B, relation_type=start_before)`；
- FF：存储 `(issue=A, related_issue=B, relation_type=finish_before)`。

左端拖到右半区按 SS 处理。目标缺少所选半区日期时，可按既有单侧日期降级：右端优先在 FS／FF 间降级，左端只在存在开始日期时创建 SS；无法满足条件则不创建。创建关系本身不改日期。

### 21.9 连线、拖拽与删除实现

**数据与约束**

1. 补齐 `TIssueRelationTypes`、`REVERSE_RELATIONS`、关系选项、工作项详情回显和 i18n。
2. P3-a 完成后再开启 `ENABLE_ISSUE_DEPENDENCIES`，让甘特请求展开 `issue_relation,issue_related`。
3. 前端和服务端共同禁止自关联；同一对工作项只允许存在一条任意方向、任意类型的关系，包括 Relates to／Duplicate of。
4. 访客、评论者、无项目编辑权限者和归档对象只读，不显示可用连接点或删除入口。

**SVG 坐标层**

- 在时间线内容容器中增加统一 SVG 层，以三次贝塞尔曲线和箭头绘制关系；坐标从当前可见 `blockIds`、行高与 `block.position` 派生。
- 双方均已加载、未被过滤、未折叠且关系两端日期齐全时绘制；条形图滚出视口不删除连线，未加载工作项不绘制悬空线。
- 条形图移动、缩放、父子折叠、分页、时间范围左右扩展时同步更新坐标；SVG 位于滚动内容内，横向和纵向滚动由容器天然驱动。
- 正常线使用 `accent-primary`，冲突线使用 `danger-primary`；箭头、线宽、行高使用既有常量或语义 token，禁止来源不明的硬编码尺寸。
- 可见路径之外增加透明宽点击区。点击打开只读“时间线依赖”弹窗，显示双方标识、名称、日期和关系类型，可跳转工作项或删除关系。

**连接点拖放**

- `ChartDraggable` 正式消费 `enableDependency`；左连接点要求开始日期，右连接点要求目标日期，悬停或键盘聚焦时显示。
- 在时间线 Store 中补真实的 `dependencyDrag` 状态：来源工作项、来源端点、指针坐标、候选目标和候选落点半区；替换固定返回 `false` 的占位方法。
- 沿用现有日期拖动的文档级鼠标监听方式，阻止连接点操作冒泡为条形图移动或打开详情；拖到边缘时支持横向自动滚动。
- 通用甘特组件只接收标准化关系边和 `onDependencyCreate/Delete` 回调，不直接引用工作项 Store；实际 API 调用留在 `BaseGanttRoot`／Relation Store。
- 创建失败时清除预览线并提示错误；删除只移除关系，不改工作项和日期。

P3-a＋P3-b 预估 5～7 个开发日。

### 21.10 日期级联算法

完整对齐新版 Plane 时，必须实现级联，不能只画线。传播图由当前已加载关系生成，算法遵守以下口径：

1. **自然日**：与官方 Timeline 口径一致，按自然日判断和位移；项目日历继续负责底纹和 MS Project 导出，不在本期擅自改成工作日自动排程。
2. **自由间隔**：只推移为恢复日期顺序所必需的关联项，不主动拉动工作项来填满或消除间隔。
3. **向后移动**：整体条后移会推动所有受影响后置项；目标日期后移推动 FS／FF 后置项；开始日期后移推动 SS 后置项。
4. **向前移动**：整体条前移只推动发生冲突的前置项；开始日期前移影响 FS／SS 前置项；目标日期前移影响 FF 前置项。不会为了缩小间隔而拉动其他工作项。
5. **保持工期**：被联动项整体平移，保留原有开始／目标日期间隔；只有单侧日期时只移动已有日期。
6. **多路径与多级**：链式传播到全部已加载关联项；多个前置时取最大的必要位移。用 visited 状态与累计位移防止既有有向环造成死循环。
7. **加载边界**：未加载或无日期的关联项不改日期，传播在该节点停止；折叠项不被后台擅自改期。
8. **预览与保存**：拖动中仅更新 MobX 预览；松开鼠标后计算一次最终更新集合并批量保存；失败时恢复所有工作项拖动前日期。
9. **详情编辑边界**：在工作项详情单独修改日期只产生冲突红线，不触发级联，也不自动修复既有冲突。

P3-c 需为 FS／SS／FF、单／双日期、多前置、多级链、自由间隔、循环数据、折叠、分页和保存失败建立独立单元测试。

### 21.11 跨项目批量保存

现有 `POST /workspaces/<slug>/projects/<project_id>/issue-dates/` 只查询 URL 项目内的工作项，且不在集合内的 ID 会被跳过。它不适合直接承担跨项目级联，否则会出现部分项目已保存、另一部分静默未保存。

完整版本新增工作区级批量日期端点，建议：

`POST /api/workspaces/<slug>/issue-dates/`

请求仍使用 `{updates: [{id, start_date?, target_date?}]}`，服务端必须：

1. 一次查询全部工作项并校验均属于当前工作区；任何 ID 不存在、已删除或不可写都整体失败，不静默跳过。
2. 按每个工作项所属项目校验 ADMIN／MEMBER 编辑权限，不能使用 URL 中单一项目权限代替全部项目。
3. 在 `transaction.atomic()` 内校验所有起止日期并执行 `bulk_update`；任一失败则整体回滚。
4. 为每个真实变更的工作项记录活动，项目 ID 取工作项自身 `project_id`。
5. 返回逐项更新结果；前端只在整体成功后提交本地最终状态，失败恢复预览。

P3-c 预估 3～5 个开发日；包含跨项目事务、活动记录与回归测试。

### 21.12 UI、性能与工程约束

- 遵循 §13 与附录 B：按钮、弹窗、菜单使用 Propel／Plane 既有组件，文案进入 22 语言包，不新增平行设计体系。
- 连线只从标准化数据派生，不在每个工作项块中各自启动全局鼠标监听；拖动期间合并 MobX 更新，避免大规模 React 重渲染。
- SVG 保留关系路径命中区，不以颜色作为唯一冲突信息；弹窗中同时展示类型和日期。
- 新增后端测试覆盖关系权限、自关联、双向重复、跨项目范围、事务回滚和 XML 结构；前端测试覆盖端点选择、落点降级、冲突判断、级联与回滚。
- 按 AGENTS.md 执行类型构建、i18n 同步检查、lint／format、Web 构建和后端检查。新 Python／TS／TSX 文件保留版权头。
- P3-d 的真实 MS Project Desktop 验收不可由“XML 能解析”替代；若本机没有该软件，功能状态只能写“待桌面兼容验收”，不能写“全部完成”。

### 21.13 可配置左栏与可输入的前后置关系

用户提供的 ClickUp Gantt 示例中，左侧不是固定的“工作项＋工期”，而是可配置表格，`Dependencies` 也是其中一列。本地可以对齐这一交互，但应使用 Plane 的菜单、弹窗、语义 token 和视图保存体系，不复制 ClickUp 视觉样式。

#### 21.13.1 列配置范围

工作项列固定且不可隐藏，保留展开箭头、标识、名称和详情入口。其他列通过“添加列／显示属性”面板配置：

| 列 | 默认 | 编辑方式 |
| --- | --- | --- |
| 工期 | 显示 | 由日期和当前工期口径派生，不直接保存文本 |
| 前置任务 Predecessors | 显示 | 可编辑，见 §21.13.3 |
| 后置任务 Successors | 隐藏 | 可编辑反向关系，也可只读显示 |
| 开始日期、目标日期 | 隐藏 | 复用日期编辑器 |
| 负责人、状态、优先级 | 隐藏 | 复用工作项属性控件 |
| Cycle、Module、Milestone、Release、Labels | 隐藏 | 只读或复用既有属性控件，不参与 WBS |
| 创建时间、更新时间、工作项标识 | 隐藏 | 只读 |

支持显示／隐藏、拖拽排序和列宽调整。首版只提供 Plane 已有字段，不提供 ClickUp 的“Create new field”；通用自定义字段系统属于另一项能力，不能放一个无实际保存能力的入口。

未保存的视图使用临时列状态；用户点击“保存视图”后，将列配置写入当前视图的 `view_props.gantt_columns`。配置使用有序数组：

`[{key, visible, width}]`

不能只扩展现有 `display_properties` 布尔集合，因为它无法表达顺序和宽度。工作项列即使提交异常配置也由前端强制保留。

#### 21.13.2 动态宽度与时间线坐标

当前 `SIDEBAR_WIDTH=360`，且侧栏、拖动、左右缩放、粘性日期标题、块行和自动滚动共有多处直接引用。可配置多列后不能继续用固定常量：

1. 根组件通过 `ResizeObserver` 测量左栏实际可视宽度，写入 Gantt Context 与 CSS 变量 `--gantt-sidebar-width`。
2. 所有时间线坐标统一读取同一个动态值；禁止各组件自行累加列宽。
3. 左栏表头与每一行使用同一个列定义注册表和同一组宽度，行高继续固定为 `BLOCK_HEIGHT`，确保左右垂直对齐。
4. 左栏设置最大可视宽度并提供内部横向滚动；时间线偏移取左栏可视宽度，不取所有列的总宽度。
5. 列显隐、排序、调宽后重新计算拖动命中、依赖端口和 SVG 连线；现有硬编码 `day(s)` 一并改为 i18n。

#### 21.13.3 前置／后置单元格如何输入

**可以输入，但输入的是关系编辑表达式，不是新增一个普通文本字段。** 单元格内容始终由 `IssueRelation` 派生，MS Project XML 导出也读取同一关系数据。

默认交互采用“输入标识搜索＋结构化选择”：

1. 点击前置任务单元格，输入 `M071-12` 或工作项名称，搜索当前工作区内有权限关联的工作项。
2. 选中后选择 FS／SS／FF，保存为对应 `IssueRelation`；后置列按相反方向写入同一关系。
3. 已有关联显示为 `M071-12 · FS`、`M071-18 · SS`，可单独删除或修改类型。
4. 自关联、双向重复、无权限和不存在的工作项在保存前提示，不创建空关系。

为覆盖 MS Project 用户的键盘录入习惯，增加高级表达式输入：

`M071-12:FS, M071-18:SS`

规则如下：

- 使用 Plane 工作项标识定位，**禁止使用会重编号的 WBS 或当前行号**；
- 支持中英文逗号分隔多个关系，类型只接受 FS／SS／FF；
- 回车后先完整解析和校验，再按“新增／保留／删除”计算差异；
- 一次编辑多个关系时使用事务性批量关系端点，任何一项失败都不得部分落库；
- 保存成功后重新从关系数据生成显示文本，用户输入原文不是权威数据；
- 甘特拖拽、工作项详情和单元格输入调用同一关系命令层，避免三套方向映射。

#### 21.13.4 与完整 MS Project 输入的差距

当前模型只能无损支持 FS／SS／FF 和零 Lag。MS Project 中常见的 `5SF`、`3FS+2d`、`4SS-1d` 还包含 SF 和正负滞后时间，本地不能仅靠一个输入框实现。

若要求完整支持，必须另行：

- 增加 SF 关系枚举及正反向映射；
- 在关系中增加带符号的 Lag 持久化字段，并明确自然日／工作日及日历口径；
- 扩展冲突判断、日期级联、MSPDI `PredecessorLink` 和回显解析；
- 增加跨时区、跨日历和负 Lag 的测试。

在这些能力落地前，输入框明确拒绝 SF 和 `+2d`／`-1d`，不能接受后静默丢弃。

#### 21.13.5 验收与工作量

- 列显隐、顺序和宽度在保存视图后刷新仍在；未保存视图不误写其他视图。
- 任意列组合下，左栏行与时间线行垂直对齐，拖动／缩放／自动滚动无横向偏移。
- 前置列和后置列新增、修改、删除后，详情、连线和 MS Project 导出的方向完全一致。
- 多关系表达式中夹带一个非法项时整体不保存；成功后可刷新还原，不依赖输入原文。
- 访客、评论者、归档工作项和无项目编辑权限者的单元格只读。

左栏配置和依赖单元格预计增加约 3～4 个开发日；不含 SF／Lag 和通用自定义字段系统。

---

## 22. 通用自定义字段系统

> v1.18 新增，已设计、待实施。目标不是只给甘特增加“Create new field”按钮，而是建立工作区可复用、项目可启用、工作项可保存值的完整字段能力。

### 22.1 范围与原则

1. 字段定义在工作区维护，可被多个项目复用；项目只控制启用、必填、顺序和项目级默认值，不复制字段定义。
2. 字段值归属于“工作项＋字段”，同一字段在不同项目保持同一类型和选项语义。
3. 工作项详情、列表、甘特左栏、导入导出使用同一字段注册表、验证器和动态控件，不分别实现。
4. 首版不做公式、Rollup、跨工作项引用、文件字段和字段间脚本；这些不是基础 CRUD 能顺带支持的能力。
5. 删除字段采用软删除；从项目停用字段只隐藏入口，不删除其他项目或历史值。

### 22.2 数据模型

| 模型 | 关键字段 | 约束与用途 |
| --- | --- | --- |
| `CustomFieldDefinition` | `workspace`、`name`、`key`、`field_type`、`description`、`config`、`default_value`、`is_active`、`sort_order` | `(workspace, key)` 唯一；`key` 创建后不可变，用于 API 与导出稳定标识 |
| `CustomFieldOption` | `field`、`label`、`value`、`color`、`sort_order` | 仅 select／multi_select；`(field, value)` 唯一；选项值不可随显示名修改 |
| `ProjectCustomField` | `project`、`field`、`is_enabled`、`is_required`、`default_value`、`sort_order` | `(project, field)` 唯一；控制字段在项目中的可用性和顺序 |
| `IssueCustomFieldValue` | `issue`、`field`、`value_json`、`updated_by`、`updated_at` | `(issue, field)` 唯一；`value_json` 为唯一权威值，不在工作项表为每个字段加列 |

`config` 只保存类型相关配置，例如数值最小／最大值、小数位、文本最大长度、日期是否含时间。不得把选项数组同时复制到 definition.config 与 Option 表。

首版以 `value_json` 支持 SQLite 与 PostgreSQL，联合索引覆盖 `(field, issue)`；常用精确筛选通过 JSON 查询与选项值完成。若未来出现大数据量范围排序需求，再增加由写入服务维护的数值／日期索引列，不在首版做双写。

### 22.3 首版字段类型与值格式

| 类型 | `value_json` 示例 | 校验 |
| --- | --- | --- |
| 单行文本／多行文本 | `"可靠性"` | 长度、空白策略 |
| 数值 | `12.5` | 有限数值、最小／最大值、小数位 |
| 日期／日期时间 | `"2027-01-15"` | ISO 格式与项目时区显示 |
| 布尔 | `true` | 严格布尔，不接受任意字符串 |
| 单选 | `"opt_evt"` 等稳定 option value | 必须属于当前字段有效选项 |
| 多选 | `["opt_a", "opt_b"]` | 去重、全部属于有效选项 |
| 人员 | `"user-uuid"` | 必须为当前工作区有效成员 |
| URL | `"https://…"` | 仅允许安全的 http／https 地址 |

空值统一为 `null`，不用空字符串、0 或 false 代替“未填写”。项目级必填在创建和显式保存字段时由后端校验；历史空值在列表中显示“待补充”，不阻塞用户保存其他无关属性。

### 22.4 API、权限与事务

- `GET/POST /workspaces/<slug>/custom-fields/`：定义列表与创建。
- `GET/PATCH/DELETE /workspaces/<slug>/custom-fields/<field_id>/`：详情、修改与软删除。
- `GET/POST/PATCH .../custom-fields/<field_id>/options/`：选项管理，删除已被引用的选项时要求先迁移值或仅归档。
- `GET/PUT /workspaces/<slug>/projects/<project_id>/custom-fields/`：项目启用、顺序、必填和默认值一次性保存。
- 工作项详情读写增加 `custom_fields` 映射；批量更新使用 `{field_id: value}` 并在单事务内完成全部类型校验。

工作区 ADMIN 管理定义；项目 ADMIN 管理项目启用；有工作项编辑权限的 MEMBER 修改值；GUEST／COMMENTER 和归档对象只读。字段定义变更与工作项值变更均记录活动，不能只在浏览器保存。

### 22.5 UI 与复用位置

1. **工作区设置／自定义字段**：字段列表、创建、编辑、类型配置、选项排序和归档。
2. **项目设置／字段**：添加已有字段、启用顺序、必填与项目默认值。
3. **工作项详情**：动态属性渲染器按项目顺序插入字段，错误显示在对应控件旁。
4. **列表与甘特左栏**：字段面板分为“Plane 属性”和“自定义字段”；“新建字段”完成定义后会自动启用当前项目并加入当前视图。
5. **筛选**：首版支持文本精确／包含、单选／多选、布尔、数值与日期范围；排序先支持数值、日期、单选和文本。
6. **项目模板**：只保存字段 ID 和项目配置，不复制工作区字段定义；目标工作区缺字段时创建前给出明确映射。

### 22.6 导入与 MS Project 导出

- 通用导入按字段 `key` 匹配列，先校验再写值；未知字段不静默忽略，进入导入预览的错误／跳过列。
- MS Project XML 使用 `ExtendedAttributes` 建立友好字段名：文本映射 Text，数值映射 Number，日期映射 Date，布尔映射 Flag；单选／多选导出显示标签而非 option ID。
- 自定义字段 UUID／key 另存隐藏映射信息，保证再次查看导出文件时能追溯定义；自定义字段不参与 WBS、OutlineLevel 或依赖方向。
- 字段类型修改只有在新旧值可无损转换时允许；否则要求新建字段并迁移，不能强行清空已有值。

---

## 23. 统一甘特行模型、阶段 WBS 与 FS Lag

> 本章是 v1.18 的权威设计，取代 §21 中被标记为历史口径的项目根、Cycle、Task ID 输入和 Lag 内容。
>
> **v1.19 补充：** 统一行模型、阶段 WBS、表达式和左右一致行为继续有效；持久化改为 §24 的 `IssueScheduleDependency`，排期改为 MPXJ＋自动／手动模式＋变化集，§23.7 的组件替换路线已废止。

### 23.1 权威 WBS 与 Task ID

单项目计划的固定层级为：**项目 → 阶段 → 根工作项 → 子工作项 → 更深层子工作项**。项目和阶段都是真实显示在左右两侧的摘要行，不是导出时临时补的隐藏节点。

| Task ID | WBS / OutlineNumber | OutlineLevel | 行类型 | 示例 |
| --- | --- | --- | --- | --- |
| 1 | `1` | 1 | 项目摘要 | M071 项目 |
| 2 | `1.1` | 2 | 阶段摘要 | EVT |
| 3 | `1.1.1` | 3 | 根工作项 | EVT 整机测试 |
| 4 | `1.1.1.1` | 4 | 子工作项 | 制定测试计划 |
| 5 | `1.1.1.2` | 4 | 子工作项 | 可靠性试验 |
| 6 | `1.2` | 2 | 阶段摘要 | DVT |
| 7 | `1.2.1` | 3 | 根工作项 | DVT 样机验证 |

规则：

1. 阶段按 `Cycle.sort_order → start_date → id` 排序；根工作项和子工作项按 `sort_order → sequence_id → id` 排序。
2. 对完整项目树做深度优先先序遍历，同时生成连续 Task ID 与分层 WBS。Task ID 是 MS Project 风格行标识，WBS 是层级编码，两者不再混用。
3. 过滤和折叠只改变可见行，不重排完整树的 Task ID／WBS，因此可见 ID 可以不连续；阶段或工作项真正重排后才重新计算整棵树。
4. 关系保存只使用工作项 UUID。Task ID／WBS 仅是当前计划树的输入和显示地址，重排后通过 UUID 自动换显示，不产生关系漂移。
5. 未分配阶段的根工作项放入排在最后的虚拟“未分配阶段”摘要行，仍保持工作项位于第 3 层；虚拟阶段不创建 Cycle 数据，不参与依赖编辑。

### 23.2 Cycle 改为阶段后的数据约束

为兼容现有代码，数据库模型和 URL 可暂时保留 `Cycle`／`cycles` 名称，所有业务文案统一显示“阶段”；是否做物理表重命名另行评估，不把改名和大迁移捆绑。

1. 一个根工作项最多属于一个有效阶段；在 `CycleIssue` 上增加“每个 issue 仅一条未删除关系”的条件唯一约束。
2. 子工作项不独立选择阶段，始终继承其根工作项阶段。移动根工作项阶段即移动整棵子树，禁止出现父子分属不同阶段而破坏 WBS。
3. 工作项详情和甘特只在根工作项行开放阶段编辑器；子工作项显示继承来源。
4. 迁移前审计现有多 Cycle 和子项独立 Cycle 数据，逐项选择保留阶段；不得按“取第一条”静默丢弃。
5. 阶段自身开始／结束日期是计划边界，另存 Plane 属性。MS Project 摘要条的 Start／Finish 由子任务 rollup；原阶段边界写入自定义字段并在越界时提示，不静默改写阶段边界。

### 23.3 左右共用的行注册表

建立唯一 `GanttPlanRow` 数据源，左侧表格、右侧条形图、SVG 连线、MS Project 导出均从它派生：

`{rowId, taskId, wbs, outlineLevel, entityType, entityId, parentRowId, stageId, start, end, isSummary, isLeaf, canEdit, canLink}`

- `entityType` 为 `project | stage | issue`；项目和阶段使用带类型前缀的 rowId，工作项使用 UUID，避免 ID 冲突。
- 保存完整 `allRows` 与当前 `visibleRows`；折叠、过滤和虚拟列表只消费 visibleRows，不各自重算父子关系。
- 左栏行高、右侧行高、滚动、选择、拖拽源和连线端口都使用同一个 rowId；禁止左侧按 Cycle 分组、右侧仍按原 issueIds 平铺。
- 项目与阶段显示摘要条且不可直接拖拽日期；阶段计划边界在阶段编辑器修改。含子项的父工作项按摘要条处理，首版不通过拖动父条隐式移动整棵子树。
- 项目／阶段不开放关系端口；工作项／子工作项开放。父工作项既有关系可显示，但其摘要日期与依赖冲突只提示，不自动移动整棵子树。

### 23.4 右侧拖拽、关系线与左侧输入的一致行为

1. 从工作项右端拖到另一工作项左半区，默认创建 FS＋0D；左半区／右半区组合仍可形成 SS／FF。
2. 右侧创建后，左侧前置单元格立即显示对应表达式，例如 `3FS`；后置工作项是 Task ID 8 时，在前置项为 3 的关系上显示 `3FS+2D`。
3. 左侧把表达式改为 `3FS+2D` 后，右侧同一条线更新 tooltip／`+2D` 标签、冲突颜色和后续级联，不新增第二条线。
4. 点击连线与点击左侧关系 chip 打开同一个关系编辑器，可修改类型、Lag 或删除；两侧同时刷新。
5. 选中任一侧关系时，另一侧同步高亮；无编辑权限时两侧均只读。
6. 过滤或折叠导致一端不可见时不绘制悬空线，但左侧仍可用稳定工作项标识显示隐藏关系，不能因 Task ID 暂不可见而丢失信息。

### 23.5 `3FS+2D` 表达式与持久化

首版支持：

- `3FS`：Task ID 3 为前置，FS，零 Lag；
- `3FS+2D`：FS，延迟 2 个工作日；
- `3FS-2D`：FS，提前重叠 2 个工作日；
- `M071-12:FS+2D`：使用稳定工作项标识的等价输入；
- 多个关系使用中英文逗号或分号分隔。

解析器先按当前完整 `allRows` 将数字 Task ID 解析为工作项 UUID，再进入统一关系命令层。项目／阶段摘要行、隐藏但存在的合法工作项、已删除项和无权限项分别给出不同错误；不能把所有错误都报成“格式不正确”。

`IssueRelation` 新增：

`lag_minutes = models.IntegerField(default=0)`

> **v1.19 起本节持久化方案已作废：** 不要在 `IssueRelation` 上加 `lag_minutes`，排期依赖改用 §24.4 的独立 `IssueScheduleDependency`。本节保留的只有表达式语法、Lag 的日历解释和左右一致性规则。

- `+2D` 存为 `+960`，每天按 8 工作小时；`-2D` 存为 `-960`。
- `D` 表示工作日，不是自然日；首版不支持百分比、`ED` 经过日、小时或周。
- 正 Lag 表示延迟，负 Lag 表示提前重叠；反向查看同一关系时不把符号取反，始终沿“前置 → 后置”方向解释。
- 首版继续支持 FS／SS／FF；SF 尚未加入时明确拒绝，不因第三方组件支持 SF 就自动开放。

### 23.6 工作日 Lag、冲突与级联

按 Microsoft Project 口径，Lag 使用**后置工作项日历**；没有任务日历时使用项目默认日历。后置时区、工作日和调休必须参与计算。

以具体工作时间计算，禁止简单做“日期＋2”：

1. FS：从前置完成时间开始，在后置日历上加减 `lag_minutes`，再取满足约束的后置可工作开始时间。`+2D` 表示前置完成后保留两个完整工作日的延隔，后置在下一可工作时间开始。
2. SS：以前置开始时间为基准，在后置日历上应用 Lag，约束后置开始时间。
3. FF：以前置完成时间为基准，约束后置完成时间。
4. 创建／修改关系只标出满足或冲突，不自动改日期；拖动工作项日期时，级联算法使用同一约束函数求最小必要位移。
5. 多前置时逐个计算候选时间并取最严格的有效约束；循环检测、自由间隔和失败回滚继续遵循 §21.10～§21.11。

MS Project XML 中，`PredecessorLink.Type` 映射 FS／SS／FF，`LinkLag = lag_minutes × 10`（MSPDI 以十分之一分钟存储），LagFormat 使用工作日格式；导入验收必须核对 `3FS+2D` 在桌面软件中仍显示为同一类型和延隔。

### 23.7 甘特组件选型与验证门槛（v1.19 已终止）

v1.18 曾验证 DHTMLX Community 的树形网格、可配置列、关系＋Lag 和拖拽连线，并制作隔离 HTML。**该路线已终止，不进入 Plane 生产代码。** 用户目标是增强现有 Plane 甘特，不是替换底层 UI；DHTMLX Pro、Bryntum 付费版和其他甘特组件均不在默认实施范围。

原 HTML 只保留为交互研究，新的权威技术路线见 §24：现有 Plane React／MobX 甘特＋Django Plan API＋独立 Java/MPXJ 无界面排期服务。MSPDI 由后端生成，不使用任何甘特厂商的在线导出服务。

### 23.8 端到端验收场景

1. 固定样本的项目／EVT／首个根工作项分别显示 Task ID 1／2／3，WBS 为 1／1.1／1.1.1，左右行完全一致。
2. 在 Task ID 8 的前置单元格输入 `3FS+2D`，保存后数据库关系双方 UUID 正确、Lag 为 960；右侧仅一条 FS 线并显示 +2D。
3. 从右侧 Task ID 3 拖到 8，左侧生成 `3FS`；随后点击任一侧修改为 +2D，另一侧和详情页同步。
4. 阶段或工作项重排后 Task ID／WBS 可按规则变化，但关系仍指向原 UUID，刷新后无错连。
5. 周五完成、周末和调休、后置独立日历、正负 2D、多前置与链式级联均有精确日期断言。
6. 新建自定义字段后，可立即在项目启用、详情填值、甘特加列、列表筛选并导出为对应 ExtendedAttribute。
7. 未分配阶段、多 Cycle 历史数据、父子阶段继承和虚拟未分配阶段均通过迁移与显示测试。

---

## 24. 保留 Plane 甘特的 MPXJ 排期服务方案

> 本章是 v1.19 的**最高优先级实施口径**。它纠正 v1.18 的组件替换方向：现有 Plane 甘特继续负责渲染和交互，MPXJ 只作为无界面排期与 MSPDI 引擎。当前状态为“独立规则验证完成，Plane 集成待实施”，不得把验证脚本或 HTML 原型写成生产功能已落地。

### 24.1 最终决策与边界

| 层 | 决策 | 明确不做 |
| --- | --- | --- |
| 前端 | 保留 `GanttChartRoot`、`BaseGanttRoot`、现有条形图、React 与 MobX；沿现有扩展点补关系、列和变化集 | 不引入 DHTMLX／Bryntum，不并行运行第二套甘特行状态 |
| 后端应用层 | Django 负责权限、事务、版本、成环业务校验、活动记录、预览与提交 | 不让计算引擎直接写 Plane 数据库 |
| 排期引擎 | 独立 Java 服务调用 MPXJ `MicrosoftScheduler`，无状态接收计划快照并返回结果 | 不在 Django 生产进程内嵌入 JPype／JVM |
| 文件互操作 | 同一 MPXJ 模型生成 MSPDI XML，复用 Plane 导出历史与认证下载 | 不生成 `.mpp`，不调用第三方在线导出，不做双向同步 |
| 首版关系范围 | 同一 Plane 项目内的 FS／SS／FF＋有符号工作日 Lag | 跨项目排期、SF、资源平衡和双向 MS Project 同步后置 |

“不改前端方式”指不换 UI 组件、技术栈和状态模型；**不等于完全不修改前端代码**。右侧端口与连线、左侧表达式编辑、关系弹窗、冲突态和变化集确认仍需在现有组件内实现。

### 24.2 已完成的 MPXJ 实测证据

验证产物位于 `schedule-engine-validation/`：报告 `MPXJ排期引擎验证报告.md`、脚本 `validate_mpxj.py`、机器结果 `results/validation-results.json` 和样本 `results/m071-mpxj-scheduled.xml`。

| 验证项 | 实测结论 |
| --- | --- |
| 运行环境 | MPXJ 16.10.0、JPype1 1.8.1、Temurin JRE 21.0.13.1；真实 JVM 中调用 `org.mpxj.cpm.MicrosoftScheduler` |
| 功能断言 | **42 项全部通过**，连续三次重跑通过；性能单独记录，不混成功能断言 |
| `3FS+2D` | Task 3：2027-01-04 08:00 → 2027-01-06 17:00；Task 4：2027-01-11 08:00 → 2027-01-12 17:00 |
| 日历与关系 | FS 跨周末、`FS-1D`、项目假日、后置项专属日历、多前置、级联、`SS+1D`、`FF+1D` 均通过 |
| WBS | 项目 `1`、阶段 `1.1`、根工作项 `1.1.1`、子工作项 `1.1.3.1`；OutlineLevel 分别为 1／2／3／4 |
| 成环 | 循环关系抛出 `org.mpxj.cpm.CycleException` |
| MSPDI | Task 4 原始字段 `PredecessorUID=3`、`Type=1`、`LinkLag=9600`、`LagFormat=7`；回读保留日期、FS 和 `2.0d` |
| 自动任务 | 已有较晚日期会被全计划重算提前到最早可行日期，不是“只推不拉”算法；**无前置的自动任务会被直接拉到项目开始日**（2027-02-01 的任务排成 2027-01-04，见 §26.4 探针） |
| 手动任务 | 相同依赖下保留原日期，因此 Plane 必须显式保存计划模式并单独显示冲突 |
| 性能观察 | 1000 个链式任务的单纯调度约 38～55ms；不含装配、网络、序列化和数据库，不能作为端到端承诺 |

**尚未通过的发布门槛：** 本机没有 Microsoft Project Desktop，尚未完成桌面版首次打开和再次 Recalculate 的原生对照；不能宣称所有场景与微软完全一致。

### 24.3 目标架构与职责

```text
Plane 现有甘特（React + MobX）
  │ 拖动／缩放／端口连线／表达式输入
  ▼
Django Plan Command API
  ├─ 权限、归档、同项目、重复、自关联与成环校验
  ├─ Plan Snapshot：行树、WBS、日期、工期、日历、计划模式、依赖
  ├─ base_version 与乐观锁
  ▼
独立 Java Schedule Service（无状态）
  ├─ Plane Snapshot → MPXJ ProjectFile
  ├─ MicrosoftScheduler.schedule
  ├─ 冲突、摘要与变更原因归一化
  └─ MSPDI Writer
  ▼
ScheduleResult / PlanPreview
  ├─ changes：issue_id、old_start、old_finish、new_start、new_finish、reason
  ├─ conflicts：手动任务或无法满足的依赖
  └─ base_version / next_version / expires_at
  ▼
用户确认 → Django 单事务提交 → MobX 变化集 → 各视图刷新
```

Java 服务不得持有 Plane 会话或直接访问 Plane 数据库；同一请求快照必须包含全部参与计算的自动任务、手动任务、摘要和日历，避免按前端“已加载行”排期而造成数据缺页。

### 24.4 数据模型：与现有关系和工作项解耦

#### `IssueScheduleDependency`

建议继承 `ProjectBaseModel`，字段如下：

| 字段 | 类型 | 规则 |
| --- | --- | --- |
| `predecessor` | FK `Issue` | 前置工作项 UUID，删除级联 |
| `successor` | FK `Issue` | 后置工作项 UUID，删除级联 |
| `relation_type` | `FS／SS／FF` | 首版拒绝 SF |
| `lag_minutes` | signed integer | `+2D=960`，`-2D=-960`；每天 8 工作小时 |
| `created_by` | 继承或显式 FK | 审计 |
| 时间戳／软删除 | 继承基类 | 支持历史和恢复 |

服务端约束：两者均属于 URL 项目、`predecessor != successor`、两者均为非摘要工作项、活动记录内同一有序对唯一、保存前做全图成环检测。Task ID 只在表达式解析时出现，数据库始终保存 UUID。

**不直接扩展 `IssueRelation`：** 当前模型对同一对工作项只允许一条活动关系，且没有 Lag；排期依赖与 Relates to／Duplicate／Blocked by 可以并存。若未来需要在详情“关系”区展示计划依赖，使用只读适配器聚合两个来源，不做双写。

#### `ProjectPlanSettings` 与 `IssuePlanSettings`

- 项目：`scheduling_enabled=false`、`default_issue_mode=manual`、`plan_version=1`、默认日历和表达式／列配置版本。
- 工作项：`scheduling_mode=manual|auto`，默认跟随项目；存量数据一律初始化为手动，避免升级后全项目日期被重算。
- 摘要行不保存独立计划模式，日期始终由子项派生。
- 工作日历继续复用现有项目／工作项日历，不建立第二套日历来源。

#### `PlanPreview`

保存 `project`、`base_version`、`trigger`、`snapshot_hash`、`changes_json`、`conflicts_json`、`status`、`expires_at` 和创建人。确认只接受未过期、未提交且版本一致的预览；正式提交后记录一组关联活动，便于审计和撤销。

### 24.5 Plan API 契约

统一挂在 `/api/workspaces/<slug>/projects/<project_id>/plan/` 下：

| API | 用途 |
| --- | --- |
| `GET /` | 返回完整行树、WBS、依赖、计划模式、日历版本和 `plan_version` |
| `POST /dependencies/` | 创建结构化依赖；表达式先由应用层解析为 UUID |
| `PATCH /dependencies/<id>/` | 修改 FS／SS／FF 或 Lag，不自动改日期 |
| `DELETE /dependencies/<id>/` | 删除依赖，不改日期 |
| `POST /schedule-preview/` | 接收触发操作和 base_version，执行 `dry_run`，返回变化集与冲突 |
| `POST /apply/` | 单次明确操作（拖动、改日期）直接应用：服务端同样先算完整变化集，通过后单事务提交，返回 `changes`、`conflicts`、`next_version`、`batch_id`；只允许把日期向后推，不静默提前 |
| `POST /schedule-commit/` | 接收 preview_id 和 base_version，乐观锁校验后单事务提交 |
| `POST /batches/<batch_id>/undo/` | 撤销一个计划批次，恢复该批次日期；重新校验版本与权限，不覆盖之后的新编辑 |
| `GET /ms-project.xml` | 从同一持久化计划模型生成 MSPDI，不读取浏览器状态 |

`apply` 与 `schedule-preview` 的区别只在“是否需要用户二次确认”，不在计算是否完整：两者都必须服务端装配权威快照、跑同一套 MPXJ 规则并做版本／权限／成环校验。

预览请求不能只发送被拖动行；Django 在服务端重新装配权威快照。提交时重新查询所有目标工作项，任何一项被其他视图修改、删除、归档或失去权限，都返回版本冲突并使整个预览失效。

### 24.6 全自动排期、冲突与跨视图写入政策

1. **全项目自动（v1.24 定稿）：** 日期由依赖＋工作日历推导，没有“自动／手动”开关，工具栏也不再有“预览排期”。任何一次拖动、缩放、建链、改 Lag 都在松手或失焦瞬间生效。
2. **锁定日期：** 少数必须固定的行（外部里程碑、客户承诺日）用工作项属性 `plan_constraint=SNET` 表达，在详情里设置，甘特只显示不提供开关。
3. **服务端仍先算后写：** 每次操作都走 `dry_run` 计算 → `plan_version` 乐观锁 → 单事务提交 → 返回变化集与 `batch_id`；“确认”由用户的手势承担，不再多一次弹窗。
4. **其他视图编辑日期：** 与甘特同一套算法、同一批次，不在列表、看板或详情里另起一套；违反依赖时照常标冲突。
5. **摘要行：** 项目、阶段和有子项的工作项只读汇总；无日期工作项不被虚构工期，是否纳入 MS Project 由导出规则明确处理。
6. **Lag：** `D` 为工作日，按后置工作项日历计算；无任务日历时使用项目默认日历。MSPDI `LinkLag=lag_minutes×10`。
7. **撤销：** 一次操作一个批次，可整批回滚；回滚同样校验 `plan_version`，后续编辑已覆盖时不强行回滚。

### 24.7 现有 Plane 前端改造点

- `BaseGanttRoot` 已有 `updateIssueDates` 和 `updateBlockDates` 链路，改为调用计划预览／提交，不再把浏览器计算的级联日期直接当权威结果。
- `enableDependency` 已透传但 `ChartDraggable` 尚未完整消费，`getIsCurrentDependencyDragging()` 仍是占位；在现有时间线 Store 中补真实依赖拖拽状态。
- 通用 `GanttChartRoot` 只接收标准化行、关系边和回调，不直接引用 Issue Store；实际 API 调用留在 Issue Gantt 适配层。
- 新能力由 `projectIssuePlanning` 功能开关和项目计划设置共同开启，默认只作用于项目工作项甘特；模块、Epic 等其他甘特保持原行为。
- 左栏从固定 `SIDEBAR_WIDTH` 改为统一行注册表驱动的动态网格；表头、数据行、条形图粘性标题、缩放和自动滚动读取同一宽度。
- SVG 关系层从可见行和实时条形位置派生坐标；折叠或过滤导致一端不可见时不画悬空线，但不删除持久化关系。
- 所有变更先进入 MobX 预览；只有 commit 成功后合并最终变化集，失败恢复拖动前快照。

### 24.8 对其他视图的影响与隔离

| 视图／能力 | 可能影响 | 强制保护 |
| --- | --- | --- |
| 任务列表／看板 | 自动任务日期变化；按日期排序时卡片位置变化 | 预览中列出受影响工作项；提交后统一失效缓存，不修改列表组件结构 |
| 日历视图 | 工作项移动到新日期 | 使用同一变化集刷新；提交失败不保留局部乐观更新 |
| 工作项详情 | 日期、计划模式和冲突状态变化 | 活动记录标注计划批次和触发前置项；普通关系列表不改变语义 |
| 模块／Epic 甘特 | 修改公共组件可能波及 | 新参数默认关闭；只在项目 Issue Gantt 注入计划适配器，并做独立回归 |
| 通用自定义字段 | 全量加载导致列表负载和 N+1 查询 | 独立值表、按 `include/fields` 请求、默认列隐藏、批量预取；不侵入基础列表必需字段 |
| 通知与活动 | 一次排期可能产生大量消息 | 一个计划批次聚合同步，保留逐项历史但避免重复推送 |
| 并发编辑 | 其他视图在预览期间修改同一工作项 | `base_version`＋逐项版本校验，过期预览整体失效 |
| 权限 | 预览后成员权限或项目归档状态改变 | commit 时重新鉴权，不依赖预览时结果 |

结论：**其他视图的 UI 可以不变，但共享日期会按用户确认的变化集联动。** 这是业务结果，不应被描述为“完全没有影响”。

### 24.9 MSPDI 与自定义字段

- 项目、阶段、根工作项和子工作项按 §23.1 的同一行树生成 Task ID、OutlineNumber、WBS 和 OutlineLevel。
- 项目与阶段是摘要任务；未分配阶段使用虚拟摘要行但不写入 Issue 父子关系。
- 通用自定义字段沿用 §22 的定义和选项，映射到 MSPDI ExtendedAttributes；值类型和选项 ID 在导出时再次校验。
- 资源映射首版只保留负责人基本信息，不引入工时、工作日志或资源平衡。
- 文件生成后继续复用 Plane 异步导出、ZIP、历史和认证下载；MPXJ 服务可以返回 XML 字节，但最终权限和下载审计由 Django 负责。

### 24.10 实施顺序与发布门禁

1. **P3-a：** 建设计划依赖、项目／工作项计划设置、完整 Plan Snapshot 和表达式解析；现有 `IssueRelation` 与 `Issue.parent_id` 回归。
2. **P3-e：** 将已验证脚本转为独立 Java 服务，完成 Snapshot／Result 契约、42 项黄金案例服务化重跑和真实 Plane 日历适配。
3. **P3-b：** 在现有甘特补统一行注册表、可配置左栏、端口、SVG 连线、表达式与 Lag 编辑器；禁止引入替代 UI 组件。
4. **P3-c：** 落地自动／手动、preview／commit、乐观锁、活动批次、撤销及跨视图缓存失效。
5. **P3-d：** MSPDI 与 ExtendedAttributes 导出，复用既有导出闭环。
6. **P3-r：** MS Project Desktop 原生对照、1000／5000 行端到端性能、并发回滚和其他视图回归全部通过后才开启项目功能开关。

发布必须同时满足：无组件替换、42 项黄金案例不回归、真实 MS Project 对照通过、变化集可解释、手动任务不被擅改、其他视图回归通过。

### 24.11 v1.19 交互验收（已被 §25 取代）

> **v1.20 起本节交互结论作废：** 下表的“拖动先弹预览、确认后才改日期”已被 §25.1 的“单拖直接生效＋撤销”替代。本节仅保留为 v1.19 的验收历史，不得据此实现前端。

最终交互模型为 `ui-design-runs/gantt-component-validation/统一甘特计划模型.html`。它是**原生 HTML／JavaScript 的 Plane 交互说明**，不依赖第三方甘特 UI 组件，也不代表生产代码已经实施。页面明确展示“现有 Plane 甘特 → Django Plan API → Java／MPXJ → 预览变化集”的目标架构。

已在内置浏览器逐项实测：

1. 项目／阶段／工作项／子工作项的 Task ID、WBS、摘要日期和 `3FS+2D` 首屏正确。
2. 新建“认证要求”单选字段后立即生成动态列；WBS 列可通过字段面板隐藏，左右行仍对齐。
3. 左侧输入 `3FS+3D` 后，右侧同一关系更新为 `+3D` 并显示一个冲突；双击连线改为 `3FS+4D` 后，左侧表达式、右侧标签和红色冲突状态一致。
4. 真实拖动 Task 3 一天，预览显示 Task 3 为 2027-01-05 → 2027-01-07、Task 4 为 2027-01-12 → 2027-01-13；确认前不修改原日期。
5. 从 Task 6 完成端端口拖到 Task 3，右侧创建 FS 关系，左侧同步显示 `6FS`。
6. 假日案例 `3FS+1D` 的预览为 Task 4：2027-01-19 → 2027-01-20；确认后任务条、摘要和左侧表达式同步更新。
7. 取消预览会同时恢复日期和关系，回到 Task 3／4 初始日期及 `3FS+2D`，没有残留半份 dry_run 修改。
8. 最终浏览器控制台无错误。HTML 使用内存示例数据，不连接 Plane API；生产端 Java 服务、数据库事务、版本冲突和其他视图联动仍需按本章实施与验收。

---

## 25. v1.20 甘特交互纠偏：单拖免确认、表头加列与固定左栏

> **本章是甘特交互的最新权威口径，优先于 §24 中“每次拖动均打开变化集确认框”的描述。** §24 的 MPXJ 引擎、独立依赖模型、版本校验、事务及跨视图隔离结论不变；本章只纠正用户交互和提交触发方式。

### 25.1 普通拖动：直接生效，不再每次确认

后端需要安全计算，不等于前端必须每次弹窗。两类操作分开：

| 操作 | 用户交互 | 服务端行为 |
| --- | --- | --- |
| 拖动任务条（平移／缩放） | 松手即重排并保存，toast 给“撤销” | 一次 `apply`：装配 → 计算 → 版本／权限复核 → 单事务提交，返回变化集与 `batch_id` |
| 拖端口建链、改类型、改 Lag | 松手或失焦即生效并重排 | 关系与日期进同一批次，同样可撤销 |
| 点连线删除关系 | 立即删除，日期保持不变 | 记入同一批次，可撤销 |
| 批量导入、整项目回填 | 后台任务 + 进度提示，不弹确认 | 分批提交，逐批可回滚 |

“预览排期”按钮自 v1.24 删除：用户已经用鼠标表达了要改什么，再让他确认一次属于重复劳动；服务端的 dry_run 与事务保护一个都不少。

单拖接口建议为 `POST /projects/<project_id>/plan/apply/`，输入触发工作项、请求日期、`base_version` 和操作来源，输出逐项变化、冲突、新 `plan_version` 和 `batch_id`。它不是绕过 `dry_run`：服务端仍先计算并校验完整变化集，只是**自动确认这一次明确的用户操作**，不让用户重复确认。

撤销针对一个操作批次：`POST /plan/batches/<batch_id>/undo/` 必须重新校验当前版本和权限；若后续操作已经覆盖相关日期，不得强行回滚。轻提示建议为“已更新 3 项日期 · 撤销”，而不是再次打开模态框。

### 25.2 字段不是一类：系统属性、计划专用字段、自定义字段

| 类别 | 例子 | 权威来源 | 在甘特中的行为 |
| --- | --- | --- | --- |
| Plane 系统属性 | 工作项名称、开始日期、完成日期、负责人、状态、优先级、阶段、计划模式 | `Issue`、既有关系或 `IssuePlanSettings` | 使用 Plane 原生编辑器；可配置显隐／顺序，但不能当作自定义字段删除或改类型；名称列始终保留 |
| 计划专用字段 | Task ID、WBS、前置任务、工期、后续可扩展的关键路径 | 行注册表、WBS 树、`IssueScheduleDependency`、排期结果 | Task ID／WBS／工期是派生值，只读；“前置任务”是 `3FS+2D` 专用关系编辑器，不存入通用自定义字段值表。Task ID 会随真实重排变化，不是稳定业务标识 |
| 通用自定义字段 | 可靠性等级、认证要求及用户新建的文本／数值／日期／选项字段 | 自定义字段定义表和字段值表 | 与工作项详情“属性”区域共用同一定义、选项、权限和值；甘特只是另一个展示／编辑入口 |
| 视图布局配置 | 当前显示哪些列、列顺序、列宽、左栏宽度 | 甘特视图配置 | 只保存字段 ID 和布局，不复制字段值，不决定字段是否存在于工作项详情 |

因此，用户的判断成立：**既有 Plane 属性是固定语义的系统字段，后来扩展的是可配置字段，WBS 和依赖则是另一组计划专用字段。**三者可以出现在同一个“＋”列选择器中，但数据模型不能混用。

### 25.3 ClickUp 式表头“＋”列配置

1. 移除甘特顶部工具栏中的“字段”和“新建字段”按钮。
2. 在左栏最后一个字段标题之后放置常驻“＋”，并固定在左栏表头右缘；横向滚动时仍可访问。
3. 点击“＋”后，在按钮附近展开列选择器，提供字段搜索及以上三类分组；勾选即加列，取消勾选即移除。
4. “新建字段”只放在该选择器底部，创建的是**通用自定义字段**，创建后立即加入当前视图，并同步可用于工作项详情属性。
5. 列配置属于当前甘特视图；字段定义属于工作区／项目，字段值属于工作项。三者分别保存。

### 25.4 左栏固定宽度与内部横向滚动

- 桌面默认左栏宽度为 **680 px**，可记忆用户调整值，但不随字段数量向外撑宽，也不挤压右侧时间轴。
- 所有可见列宽之和大于左栏可视宽度时，**仅左栏内部出现横向滚动**；右侧时间轴维持自己的横向滚动。
- “＋”作为表头右缘的固定操作位，不参与列宽压缩；工作项名称始终显示，其他系统／计划／自定义列可显隐。
- 左右两侧共用同一行模型和行高；垂直滚动必须同步，不能因左栏横向滚动破坏行对齐。
- 小屏可使用响应式固定比例宽度，但仍遵守“列多时左栏内部滚动”，不改成整页横向撑开。

### 25.5 v1.20 HTML 验收标准

1. 普通任务条拖动后不出现模态框，日期和受影响的自动后置项直接更新；点击“撤销”恢复本批日期。
2. “预览排期”按钮仍打开显式变化集；整项目演示的确认／取消语义保持正确。
3. 左栏表头右缘“＋”可打开分组字段选择器，顶部工具栏不再出现字段按钮。
4. 勾选开始日期、负责人、状态、优先级和自定义字段后，左栏总宽可超过可视宽度，但左栏本身保持 680 px，内部可横向滚动，“＋”仍可见。
5. 既有前置表达式、SVG 连线、冲突和端口建链行为不回归，浏览器控制台无错误。

**2026-12-12 浏览器实测结果：** 普通拖动 Task 3 一天后，Task 3 直接变为 2027-01-05 → 2027-01-07、Task 4 直接变为 2027-01-12 → 2027-01-13，未出现模态框；点击“撤销”后两项恢复 2027-01-04 → 2027-01-06 和 2027-01-11 → 2027-01-12。字段从 4 列增加到 12 列后，当前响应式左栏 `clientWidth` 保持 422 px，`scrollWidth` 从 679 增至 1210，滚动至最右端后“＋”仍完整可见。表头入口新建“认证要求”成功加入动态列；整项目预览正常打开，`3FS+3D` 同步为右侧 `+3D` 并产生冲突。最终控制台错误为 `[]`。

---

## 26. v1.21 日期精度与排期约束口径

> **本章确认两项决策：日期只到日；不新增 `plan_start`／`plan_finish`，继续使用 `start_date`／`target_date`。** 本章补充由此产生的边界规则，并增加一条硬约束：自动排期不得静默提前日期。本章优先于 §21、§24 中关于时间粒度的假设。

### 26.1 日精度

1. `Issue.start_date`、`Issue.target_date` 保持 `DateField`，不迁移 `DateTimeField`。
2. 排期引擎内部按 **08:00 开始、17:00 结束、每天 480 分钟** 计算；写回 Plane 只取日期部分。
3. 甘特最小粒度是 1 个工作日，拖动按整天位移；不支持半天、小时和跨时区工作时段。
4. `start_date` 是计划开始，`target_date` 是计划结束兼对外承诺日期。两者在首版共用一个字段，因此必须配合 §26.5 的“不静默提前”。
5. 由于没有时间字段，**FS+0D 一律落到下一工作日 08:00**，不允许“同一天 17:00 完成后立即开始”。

### 26.2 边界规则

| 场景 | 首版规则 |
| --- | --- |
| `start_date` 落在周末或项目假日 | 吸附到下一个可工作日；提示“已按工作日历调整开始日” |
| `target_date` 落在周末或项目假日 | 吸附到上一个可工作日的 17:00，即显示该日 |
| 只有一端有日期 | 视为“未完整排期”，不参与 CPM，甘特显示为待补日期行并提示补齐 |
| `start_date > target_date` | 拒绝保存并提示，不自动交换或补工期 |
| 工期计算 | 两端之间的可工作日天数（含首尾）；`start == target` 视为 1 天 |
| 0 工期／里程碑 | 首版不支持独立里程碑任务，`start == target` 按 1 天处理，导出不生成 Milestone 标记 |
| 无日期工作项 | 不进入排期快照的自动计算；MSPDI 导出按 §24.9 的“无日期”规则处理并列入跳过报告 |
| 跨工作日边界拖动 | 向前吸附后不得早于前置约束；向后吸附后若越过依赖下限，直接按新日期重算 |

以上为可逆默认值；若业务需要“允许开始日晚于完成日表示倒排”，再单独设计，不在首版猜测。

### 26.3 Lag 只接受整工作日

- 表达式和 API 只接受 `±nD`，`n` 为非负整数；`D` 表示后置工作项日历上的完整工作日。
- 数据库仍存 `lag_minutes`，但必须满足 `lag_minutes % 480 == 0`；不满足直接返回 400，不做静默取整。
- `+2D` 存 960，MSPDI `LinkLag = 9600`、`LagFormat` 用工作日格式。首版不开放小时、`ED` 经过日和百分比；**`SF` 自 v1.22 起纳入首版**，语义与保护见 §27.6。
- 这样做的原因：日期只有日精度，小时级 Lag 无法在界面上表达，也无法可靠回写。

### 26.4 自动任务必须写约束（已实测）

MPXJ 的自动任务是“越早越好”语义：**没有前置、也没有约束的自动任务，会被直接排到项目开始日**，而不是保留原日期。新增探针 `schedule-engine-validation/probe_unlinked_auto.py` 实测：

| 场景 | 输入 | 排期结果 |
| --- | --- | --- |
| 自动任务、无前置、无约束 | 2027-02-01 → 2027-02-03 | **2027-01-04 → 2027-01-06**（被拉到项目开始日） |
| 自动任务、无前置、`Start No Earlier Than` | 2027-02-01 → 2027-02-03 | 2027-02-01 → 2027-02-03（保留） |
| 手动任务、无前置 | 2027-02-01 → 2027-02-03 | 2027-02-01 → 2027-02-03（保留） |

因此落地规则是：

1. 每个自动任务在快照里写入 `Start No Earlier Than = start_date 08:00`，除非用户显式选择“尽早开始”。
2. 只在快照内加约束，不回写 Plane 字段，不改变用户看到的日期语义。
3. “尽早开始”是逐任务的显式开关；没有该开关时，“无前置”不等于“从项目开始日启动”。
4. 这条约束同时保护了“自动模式默认手动”的存量数据：即便误开自动排期，也不会整项目塌到项目开始日。

### 26.5 单拖只后推，提前必须显式预览

`target_date` 同时承担“对客户的承诺日期”，所以：

1. **单次拖动直接生效时，只允许把后置自动任务向后推**；发现后置项有自由间隔（可以更早）时，保留原日期，不自动前移。
2. 需要“提前”时，只能通过“预览排期”整项目重排，逐项列出“提前”的变化和原因，用户确认后才写入。
3. 关系创建／修改（端口连线、`3FS+2D` 表达式）**只保存关系并标冲突，不改任何日期**；**唯一例外是显式画出 SF**：SF 的语义本身就是倒排，画出来即表达“把这个后置提前”的意图，因此允许建立 SF 时把后置拉早（仍受 §27.6 两条保护约束）。这与 §23.6.4、§24.6.3 一致，§23.4.3 中“后续级联”的表述按本条修正。
4. 手动任务永远只显示冲突，不因任何自动计算改变日期。
5. 单拖的撤销以一个 `batch_id` 为单位；若相关日期已被后续操作覆盖，撤销返回冲突而不是强写。

### 26.6 导出与回读

- `Start = start_date T08:00`，`Finish = target_date T17:00`；整日工期，不写半天。
- `PredecessorLink`：`Type` 映射 FS／SS／FF，`LinkLag = lag_minutes × 10`，`LagFormat` 使用工作日。
- **未验证风险：** 若项目日历不是每天 8 小时，`+2D` 的分钟数需要按日历重算，不能固定 960；同一份 XML 中 `LagFormat=7` 只表示显示单位。上线前需用非 8 小时日历做一次往返验证。
- 回读 MS Project 文件时只取日期；若时间部分不是 08:00／17:00，记录“时间被舍入”的导入告警，不静默改写。
- `WBS`／`OutlineNumber` 是否会被 MS Project 的 WBS 代码定义覆盖，仍需桌面版验证。

### 26.7 验收补充

1. 无前置的自动任务在单拖和整排后都保持原开始日，不被拉到项目开始日。
2. 向左拖动自动任务，后置项不前移；向右拖动，后置项按依赖后推。
3. `3FS+0D` 的后置开始日 = 前置完成日的下一个工作日。
4. `start_date` 落到周末／假日时按 §26.2 吸附并给出提示。
5. `lag_minutes` 不是 480 整数倍时接口返回 400。
6. 导出 XML 的 Start／Finish 为对应日期的 08:00／17:00，回读后日期不变。

**2026-12-12 实测（v1.21 模型）：** 将 Task 3 向左拖 3 天到 2027-01-01 后，Task 4 保持 2027-01-11 → 2027-01-12，没有被提前，提示“已更新 1 项日期”；向右拖 1 天，Task 4 被推到 2027-01-12 → 2027-01-13，提示“已更新 2 项日期”；点击撤销后两项恢复原日期，全程无确认弹窗，控制台错误为 `[]`。

## 27. v1.22→v1.23 纯图形依赖操作与 SF

> **本章结论：甘特右侧的依赖关系不再有任何编辑弹窗，全部由图形操作完成；补齐 SF，使四种关系与 MS Project 完全对齐。** 本章优先于 §26.3、§26.5 中“首版不开放 SF”“建链不改日期”的旧口径。

### 27.1 为什么去掉弹窗

v1.21 及之前的实现里，双击连线会弹出“编辑排期依赖”表单（类型下拉＋Lag 输入＋删除按钮）。这与 ClickUp 的操作习惯相反，也把“看图”和“改关系”割裂成两步。v1.22 的交互原则：

1. **看到即能改**：连线的类型由“从哪个端拖出、落到目标条的哪一半”决定，不需要先选类型再连线。
2. **不需要确认**：建链、改类型、删链都是单次操作立即生效，配合 toast 的“撤销”。
3. **图形与表格同源**：任何图形操作都会同步写回左栏“前置任务”单元格（`3FS+2D` 形式），反之在单元格里改表达式也会立刻重画连线。
4. **Lag 不进弹窗**：Lag 只在左栏单元格里以 `±nD` 编辑，图形层只表达“有没有这条关系、是什么类型”。

### 27.2 落点矩阵：一次拖拽定四种类型

前置条件：只有**叶工作项**（非摘要行）显示端口，摘要行（项目／阶段）不参与依赖。

| 从 | 落到目标条左半区 | 落到目标条右半区 |
| --- | --- | --- |
| **完成端**（条右缘圆点） | `FS` 完成后才能开始 | `FF` 完成后才能完成 |
| **开始端**（条左缘圆点） | `SS` 开始后才能开始 | `SF` 开始前必须完成 |

补充规则：

1. 拖到自身、拖到空白、拖到摘要行都拒绝，提示“请将关系落到另一个叶工作项”，不产生脏数据。
2. 同一有序对（source → target）重复连线时**不报错、不重复建**，而是把已有关系的类型改成落点对应的类型（Lag 保留）；要表达反方向依赖，需要从另一端拖。
3. 落点判定以目标条中心线为界，判定只在 `mouseup` 时做一次，拖动过程只画虚线预览。
4. 建链后左栏表达式立即变为 `3FS` / `3SF+2D` 这类唯一表达，保证“图”和“表”不会出现两套真相。
5. **起止边由类型决定，不能统一从右缘出发**：`SS`／`SF` 从前置**左缘**出线，`FS`／`FF` 从前置**右缘**出线；`FS`／`SS` 落到后置**左缘**（箭头向右），`FF`／`SF` 落到后置**右缘**（箭头向左）。每条线先向外走出 14 px 的短桩，再沿“行间空隙”走一段水平主线，最后折进目标边缘，全程正交折线、不压任务条，也不穿过前置条自身。
6. **转角必须是圆角**：所有折点用 7 px 半径的二次曲线倒角，直角会让人误以为是“表格边框”。路径由 `L`＋`Q` 交替组成，例如 `M 236 100 L 243 100 Q 250 100 250 107 …`。
7. **线上不写任何文字**：`+2D`、`SS` 这类标注一律不画在线身。类型和 Lag 只在左栏“前置任务”单元格里以 `3FS+2D` 表达，连线只承担“方向＋冲突”两个信息（箭头方向、红色虚线）。

### 27.3 删除关系：悬停时把“×”放在光标旁

第一版把“×”固定画在“连线中点”，看着不自然——用户的手指并不在那里。ClickUp 之所以自然，**是因为删除件出现在鼠标当前所在的位置**：指针压到线上，光标旁边立刻出现一个 ×，点下去就删。v1.22 按这个规则重做：

1. **以光标为圆心**：`mousemove` 把 18 px 的圆形“×”定位到 `left = x − 9`、`top = y − 9`，即 X 的中心正好落在指针尖上；指针沿线滑动，× 始终压在指尖下，不偏不倚（v1.22 第二轮曾做“右上 9／11 px 偏移”，第三轮按实机截图纠正为居中）。
2. **离开即消失**：指针离开连线 140 ms 后自动隐藏，不残留（截图里曾出现“× 停在连线中点不动”，就是隐藏计时未生效）。
3. **点哪儿都删**：× 自身 `pointer-events:none`，真正的删除动作绑在连线本体上（12 px 透明命中带，`cursor:pointer`，`title="点击连线删除依赖"`）。这样“指针压住 ×→× 隐藏→再移回→× 复现”的闪烁被彻底消除，用户看到哪儿就点哪儿。
4. **没有选中态**：不引入“选中—按 Delete—双击”等规则，规则只有一条：指到线上出 ×，点一下删。
5. **删除只删关系**：日期不回退，toast 提供“撤销”，撤销同时恢复关系与被删前日期快照。
6. **层级顺序**：日历底纹（0）＜ 依赖线（3）＜ 任务条（5）＜ 端口／缩放手柄（9～10）＜ × 图层（12，`pointer-events:none`）。连线不压任务条，条上的手柄与端口也不会被连线的透明命中带抢走。

顺带修掉一个更隐蔽的缺陷：连线 12 px 的透明命中区原本压在端口圆点上，从端点拖新线时 `elementFromPoint` 命中的是 `dep-hit` 而不是 `port`，表现为“端口拖不动”。现在任务条层级高于连线（连线在下、条在上），端口移到条外 4～11 px 的区段，与缩放手柄互不重叠。

### 27.4 任务条三段式：平移、缩放、连线

Plane 原生的手感是“条身拖动＝改日期，边缘拖动＝改工期，端点小圆＝拉关系”。v1.22 保留这三段式，并在 22 px 高的条上做明确分区：

| 命中区 | 视觉 | 拖动结果 |
| --- | --- | --- |
| 条身中间（约 60%） | `cursor: grab` | 整条平移：开始日与完成日同时顺延，工期不变 |
| 左缘 7 px | `cursor: ew-resize` | 改开始日，完成日不动，工期随之增减（最小 1 天） |
| 右缘 7 px | `cursor: ew-resize` | 改完成日，开始日不动，工期随之增减（最小 1 天） |
| 左右端点小圆（条外 4～11 px，悬停显现） | `cursor: crosshair` | 拖出依赖连线（§27.2 的 2×2 矩阵） |

实现要点：

1. 两个手柄是条内的绝对定位子元素，`z-index` 低于端点圆点，宽度 7 px；端口圆点整体外移到条外，二者不再抢命中区（这正是第一版“想拉边却拉出关系”的原因）。
2. 缩放是**基于工期**的计算：右缘 `工期 = 原工期 + Δ天`，左缘 `工期 = 原工期 − Δ天`，再反推开始／完成日，因此不会出现“日期变了工期没变”的漂移。
3. 拖动过程实时改条的 `left/width` 做预览，`mouseup` 才写回并触发一次级联；和条身平移一样是单次操作＋撤销。
4. 摘要行（项目／阶段）不显示手柄和端口，只能折叠，不参与排期。

### 27.5 成员入口：两级，不在甘特里建人

甘特里的“负责人”只是选择器，成员本身由 Plane 管理，入口有两级：

1. **工作区设置 → 成员**：把同事加进工作区，分配工作区角色（Owner／Admin／Member／Guest）。
2. **项目设置 → 成员**：把工作区成员加入本项目，决定谁能出现在该项目的负责人下拉里。
3. 甘特列、工作项侧栏“负责人”读的是同一份项目成员列表，不会出现“甘特能选、详情不能选”的错位；也没有“甘特专用成员”这种第二套数据。

v1.24 起甘特工具栏**不再放“项目成员”按钮**：成员是组织数据，入口只在工作区设置与项目设置；甘特里的“负责人”列直接读项目成员列表，点开就是原生选择器（真实环境对应 `/项目/settings/members`）。

### 27.6 SF：语义、实测与两条保护

**语义（与 MS Project 一致）**：`A SF B` 表示“B 必须不晚于 A 开始前完成”，即 B 的完成受 A 的**开始**约束，方向上会把 B 往前拉。

MPXJ 16.10.0 实测（`schedule-engine-validation/probe_sf.py`，前置 = Task 3 开始 2027-01-04 08:00）：

| 场景 | 后置任务结果 | 说明 |
| --- | --- | --- |
| `SF+0D` | 2026-12-31 → 2027-01-01 | 完成落在前置开始前的最后一个工作日 |
| `SF+1D` | 2027-01-01 → 2027-01-04 17:00 | 正 Lag 把完成日往后放，可越过前置开始当天 17:00 |
| `SF-1D` | 2026-12-30 → 2026-12-31 | 负 Lag 再往前一个工作日 |
| MSPDI 回写 | `PredecessorUID=1`、`Type=2`、`LinkLag=0`、`LagFormat=7` | SF 的 `Type` 常量是 **2**；FS=1、SS=3、FF=0 |

据此确定两条保护，缺一不可：

1. **不早于项目开始日**：SF 反推出的后置开始日若早于项目开始日 08:00，**不写入任何日期**，只把这条关系标为冲突（红色虚线＋左栏红字）。因为这种结果已经不是“排期”，而是把任务排到了项目开始之前，属于数据错误。
2. **显式画 SF 才允许拉早**：用户画出 SF 就是在表达“我要把它提前”，所以建立 SF 允许把后置提前；而**手动拖动任务条仍然只后推、不提前**（§26.5）。两个口径不冲突：一个是“改关系”的显式意图，一个是“挪日期”的隐式副作用。

另外，SF 与 FS 同时存在同一有序对时按“改类型”处理（§27.2），从根上避免 FS 与 SF 互相矛盾；若跨任务形成 A→B→C→A 的矛盾环，级联会检测状态震荡并停止，提示“依赖相互矛盾，已停止级联”，不写入半成品结果。

**SF 的反向传导（v1.35）**：SF 约束的是**前置的开始**，所以「谁动了谁」与 FS 相反——

| 操作 | 结果 |
| --- | --- |
| 拖动后置完成日 **晚于**边界 | 前置的开始（连带完成，按原工期顺延）被顶到后置完成之后的第一个工作日，后置日期不动 |
| 拖动前置开始日 **更晚** | 后置完成日被边界前推/后推，沿用升序规则 |
| 显式重算（`recalculate` 带 `pull`） | 优先把后置拉回边界，前置不动 |
| 前置是摘要行 | 不动（摘要日期由子项汇总），SF 保留但按冲突提示 |

判据落点在 `reschedule`：`relation_type == "SF"` 且 `boundary < target.finish` 且不是显式重算时，计算 `required_start = next_working(target.finish + 1D)`，前置整体右移并计入变化集（走同一个 `PlanChangeBatch`，可撤销），每轮受 `touch_count` 上限保护，收敛后边界与后置完成严格对齐。

### 27.7 建链即重排：一次操作、一个变化集、一个撤销

1. `endLink` 落定后立刻执行一次增量级联（只从这条关系出发，`forceIds` 保证即使源日期没变也求值一次），随后渲染新日期。
2. 升序（FS／SS／FF）只**后推**目标；`SF` 允许**前拉**，但受 §27.6 两条保护限制。
3. 结果通过统一的 `applyGraphChange` 落地：它在同一个动作里完成“替换任务快照 → 重算摘要 → 重绘 → 弹 toast（含撤销）”，撤销会把任务与关系一起回滚，避免出现“关系撤了、日期没回”的半状态。
4. toast 分级提示：有日期变化说“已更新 N 项日期”；有冲突说“N 项日期冲突待处理”；震荡说“依赖相互矛盾，已停止级联”。冲突不阻断保存，只阻断“悄悄改日期”。
5. 循环上限 50 轮，并用“日期签名集合”判重，防止两条关系互相推拉导致浏览器卡死。

### 27.8 在 Plane 现有前端的落点

不改 Plane 甘特组件本身，按既有路线（§24）落在三处：

| 层 | 改动 |
| --- | --- |
| 前端（`apps/web` 甘特） | 端口拖拽、落点半区判定、悬停删除图层、连线样式（冲突红虚线）、toast 撤销；表达式的双向同步复用现有“前置任务”单元格 |
| API（`apps/api`） | `IssueScheduleDependency` 增加 `type`（`FS/SS/FF/SF`）与 `lag_minutes`（480 的整数倍）、唯一约束 `(issue, predecessor, deleted_at)`；新建／改类型／删除三支接口都返回 `plan_version` 与变化集 |
| 排期服务（Java／MPXJ） | 把 `type` 映射为 MSPDI `Type`（FS=1、SS=3、FF=0、SF=2）；单链操作用增量级联，整项目重排仍走 `dry_run` → `apply`，两者共用同一份约束口径 |

**跨视图影响不变**：日期仍写 `start_date`／`target_date`，任务列表、看板、日历、详情页读到的就是新日期；视图本身不需要改造，但按日期排序的卡片会移动，这一点继续在预览弹窗里显式提示（§24.8）。

### 27.9 v1.23 验收（已实测）

在 `ui-design-runs/gantt-component-validation/统一甘特计划模型.html` 上用真实指针操作验证：

| 项 | 结果 |
| --- | --- |
| 完成端 → 左半区 | 建 `3FS`，左栏表达式同步，toast“已创建 3FS” |
| 完成端 → 右半区 | 建 `3FF`，同一有序对改类型而非新增 |
| 开始端 → 左半区 | 建 `3SS` |
| 开始端 → 右半区 | 建 `3SF`；`+2D` 时后置被拉到 01-04 → 01-05 且无冲突 |
| `3SF`（0 Lag） | 反推开始日早于项目开始日 → 日期不变、标 1 项冲突、红色虚线 |
| 线型起止点 | `3SS` 路径 `M 124 …`（前置左缘）左出、左进；`3FF` 右出、右进（箭头向左）；`3SF` 左出、右进；三种都走行间空隙不压任务条 |
| 圆角 | 路径为 `L`＋`Q` 交替，折点半径 7 px，实测 `M 236 100 L 243 100 Q 250 100 250 107 …` |
| 线上标注 | 连线上无任何文字（`.lag-label` 数量为 0），类型／Lag 只在左栏单元格 |
| 悬停定位 | 指针落在连线 (751, 403) 时，`.dep-chip` 圆心测得 (751, 403)，即 X 正好压在指尖；指针移开 140 ms 后消失 |
| 点击线身删除 | 在 (751, 403) 单击（命中 12 px 透明带而非 × 本身）：`.dep-group` 1 → 0，toast `已删除依赖关系，日期保持不变`＋撤销按钮，× 同步消失 |
| 右缘缩放 | 拖右端 3 天：`01-11 → 01-12` 变 `01-11 → 01-14`，toast“调整完成日 · 工期 4 天” |
| 左缘缩放 | 拖左端 2 天：变 `01-13 → 01-14`，toast“调整开始日 · 工期 2 天”，完成日不动 |
| 条身平移 | 拖条身 +1 天：`01-14 → 01-18`（跳过周末），工期不变，toast“拖动 +1 天” |
| 成员入口 | 工具栏无按钮；成员只在工作区设置／项目设置维护，“负责人”列读同一份项目成员（v1.24 起） |
| 撤销 | 关系类型与全部日期一起回滚 |
| 拖动任务条后违反 SF | 立即提示“1 项日期冲突待处理”，不自动回拉 |
| 控制台 | `[]`，无异常 |

**仍待后端验证（不阻塞本版交互）**：SF 在真实 `IssueScheduleDependency` 上的往返（Plane → MSPDI → MPXJ → 回写）需用桌面版 MS Project 打开 XML 复核一次 `Type=2` 与完成日；跨时区、非 8 小时项目日历下的 SF+ND 分钟数换算同样待验证（与 §26.6 的未验证风险同批处理）。

## 28. v1.24 默认全自动：删掉工具栏三个控件

### 28.1 结论

甘特工具栏只留视图与状态信息，不再提供三个控件：

| 删除的控件 | 原因 |
| --- | --- |
| ☐ 自动排期（复选框） | 排期不是可选项。项目一旦有依赖与工作日历，日期就必须由依赖推导；做成开关等于允许两种真值并存，导出 MS Project 时会出现无法解释的偏差 |
| 👥 项目成员 | 成员是组织数据，属于工作区设置与项目设置；甘特只需要一个“负责人”选择器，不需要第二个成员管理入口 |
| ▷ 预览排期 | 用户是用鼠标拖动／连线表达意图的，意图明确；再弹一次确认属于重复劳动。服务端仍先 `dry_run` 计算再提交，保护一点没少 |

替代物是一枚**被动徽标**：`⟳ 自动排期 · 改即生效`。它只陈述当前状态，不可点、不可切换。

### 28.2 交互规则（取代 §24.6 的 preview／commit 与 §25.1 的预览行）

| 动作 | 立即发生什么 | 用户看到 |
| --- | --- | --- |
| 拖动条身 | 平移开始／完成日，工期不变 | 松手即重排，toast“Task 3 拖动 +1 天 · 已更新 2 项日期 撤销” |
| 拖动左右 7 px 边缘 | 改工期（左缘改开始日、右缘改完成日） | toast“调整完成日 · 工期 4 天 撤销” |
| 从端口拖出建链 | 建 FS／SS／FF／SF 并立即按新依赖重排 | toast“已创建 3FS · 更新 2 项日期” |
| 左侧前置单元格改 `3FS+2D` | 失焦即生效并重排 | 同上；表达式不合法则红字提示、不写入 |
| 点连线删除关系 | 只删关系，日期不回退 | toast“已删除依赖关系，日期保持不变 撤销” |
| 约束互相矛盾 | 检测震荡后停止级联，只标冲突 | 红色虚线 + 状态栏“N 项日期冲突待处理”，无弹窗 |

### 28.3 数据层保留的三个例外（都不在工具栏暴露）

1. **摘要行只读：** 项目、阶段、有子项的工作项由子项汇总，不能直接改日期。
2. **锁定日期：** 外部里程碑等必须固定的行用 `plan_constraint=SNET` 表达，在工作项详情设置；甘特只显示锁形标记。
3. **写入保护：** `plan_version` 乐观锁、权限复核、单事务、`batch_id` 撤销批次照旧；并发冲突时整批回滚并说明，不做部分写入。

### 28.4 对其他视图的影响

任务列表、看板、日历、工作项详情都不出现排期开关；甘特里的改动通过同一批次传播到这些视图（日期与排序可能变化），撤销也从同一批次回滚，不会出现“甘特改了、列表没改”的双真值。

### 28.5 v1.24 验收（HTML 模型已实测）

| 项 | 结果 |
| --- | --- |
| 工具栏 | 只剩徽标“⟳ 自动排期 · 改即生效”，无复选框、无“项目成员”、无“预览排期” |
| 拖动 Task 3 +1 天 | Task 3 `01-04 → 01-06` 变 `01-05 → 01-07`；后置 Task 4 `01-11 → 01-12` 变 `01-12 → 01-13`；toast“已更新 2 项日期 撤销”；`.modal-backdrop` 保持 `display:none`（无任何弹窗） |
| 演示按钮 | 直接生效：Task 3 → `01-13 → 01-14`，Task 4 → `01-19 → 01-20`（跳过 1/15 假日与周末），不再打开 dry_run 预览 |
| 说明弹窗 | 文案改为“全自动排期”，不再提“预览排期”“项目成员” |
| 控制台 | 无异常 |

### 28.6 P3-a 后端第一批落地（v1.25）

按 §24.10 的顺序，第一批只做“数据与计算”，不动甘特外观。

| 层 | 文件 | 内容 |
| --- | --- | --- |
| 模型 | `apps/api/plane/db/models/plan.py` | `IssueScheduleDependency`：源／目标工作项、`relation_type`（FS／SS／FF／SF）、`lag_days`（整工作日），唯一约束限定未删除的同一对，按 `project+target`／`project+source` 建索引 |
| 模型 | `apps/api/plane/db/models/issue.py` | `Issue.plan_constraint`：`ASAP`（默认，日期由依赖推导）／`SNET`（不早于 `start_date`，即“锁定日期”） |
| 迁移 | `apps/api/plane/db/migrations/0133_issue_plan_dependencies.py` | 建表 + 加字段，`migrations_lockfile.txt` 由 `makemigrations` 同步（未手改） |
| 计算 | `apps/api/plane/utils/plan_expression.py` | `3FS+2D,5SS` 的解析／格式化：允许中文逗号与空格，拒绝小时 `H`、经过日 `ED`、自依赖、跨项目编号 |
| 计算 | `apps/api/plane/utils/plan_schedule.py` | 纯函数引擎：工作日历（周内工作日＋假日／调休例外）、四种关系＋整工作日 Lag、SNET 锚点、单次只后推（SF 可拉早）、循环与震荡保护、摘要行汇总 |
| 适配 | `apps/api/plane/utils/plan_service.py` | 默认日历与例外 → 引擎输入；读全项目计划；表达式落库；循环检测；单事务写回 `start_date`／`target_date` |
| API | `apps/api/plane/app/urls/plan.py` | `GET/POST /plan/dependencies/`、`PATCH/DELETE /plan/dependencies/<id>/`、`GET/PUT /plan/work-items/<issue_id>/predecessors/`、`POST /plan/recalculate/` |
| 前端 | `packages/types/src/project/plan.ts`、`apps/web/services/project/project-plan.service.ts` | 依赖、表达式、变化集与冲突的类型与服务方法（供下一批甘特调用） |

验证结果：

1. `pytest plane/tests/unit/utils/test_plan_expression.py test_plan_schedule.py` → 39 passed；
2. `manage.py check` → 0 issues；
3. `makemigrations --check --dry-run` → No changes detected；
4. `ruff check`（9 个新文件）→ All checks passed；
5. `oxlint`（2 个前端文件）→ 0 warnings，0 errors。

本批刻意没做（下一批按 §24.10 继续）：甘特右侧 SVG 连线与端口拖拽、左栏“前置任务”单元格与可配置列、`batch_id` 撤销批次与 `plan_version` 乐观锁、MSPDI 导出复用、其他视图回归。

### 28.7 P3-b 前端接线第二批落地（v1.26）

第二批把排期层接到 Plane 现有甘特上，**不改任何现有组件外观**：只在内容区叠一层只负责画线与端口的 SVG，其余交互沿用 Plane 原有的块拖拽与缩放。

| 层 | 文件 | 内容 |
| --- | --- | --- |
| 几何 | `apps/web/components/gantt-chart/chart/dependency-path.ts` | 纯函数：四种关系的锚点（FS 完成→开始／SS 开始→开始／FF 完成→完成／SF 开始→完成）、`STUB=14` 外出段、`CORNER=7` 圆角正交折线、落点→关系矩阵 |
| 连线 | `apps/web/components/gantt-chart/chart/dependency-layer.tsx` | 叠在内容区 `z-[6]` 的 SVG 层：按 `blockIds` 行序与块的 `marginLeft/width` 定位；12 px 透明命中带；悬停时“×”跟随光标、点连线即删；块两端出端口，拖端口到目标块落点决定关系 |
| 状态 | `apps/web/store/project-plan.store.ts`、`apps/web/hooks/store/use-project-plan.ts` | 只存一个 `version` 刷新令牌：写接口跑完服务端已重排，视图订阅它重新拉数据，避免计划层反向操作 issue store |
| 装配 | `apps/web/components/gantt-chart/chart/main-content.tsx` | 在原有内容区末尾挂 `<GanttDependencyLayer />`（`enableDependency !== false` 时） |
| 自动排期 | `apps/web/components/issues/issue-layouts/gantt/base-gantt-root.tsx` | 拖动工期／移动任务后调用 `/plan/recalculate/`，有变化就 `bumpVersion()` 并重取工作项；`version` 变化时也重取，保证依赖建链后图形按最新日期重排 |
| 类型 | `apps/web/store/timeline/base-timeline.store.ts` | 接口补 `blockIds`（实现里本来就有，只是接口漏声明） |

行为口径：

1. 建立依赖后若任务被推后，toast 报“N 项工作项日期已自动顺延”；无变化只报关系类型。
2. 删除依赖保留日期（toast 明示“日期保持不变”），与 §28.3 一致。
3. 连线不写 `FS／SS／+2D` 文本，关系只由端点位置与落点体现。
4. 端口与线段都不改块的 DOM；块内点击、缩放、重排仍走 Plane 原逻辑。

验证结果：

1. 几何断言（编译 `dependency-path.ts` 后跑 Node）：FS `180→400`、SS `100→400`、FF `180→460`、SF `100→460`，四条都带 `Q` 圆角；落点矩阵 `end→FS/FF`、`start→SS/SF`；同行退化不出 `NaN`；
2. `tsc --noEmit`（apps/web）→ 新增与改动文件 0 错误（其余为既有 TanStack 路由类型噪声）；
3. `oxlint`（新增 5 个文件）→ 0 warnings，0 errors。

本批未做：左栏“前置任务”表达式单元格与“＋”可配置列、`batch_id` 撤销、`plan_version` 乐观锁、MSPDI 导出、列表／看板订阅 `version` 的重取、依赖写接口的 contract 测试（本机无 DB）。

### 28.8 P3-c 左栏“前置任务”单元格落地（v1.27）

左栏沿用 Plane 原有行，只在名称后、工期前插一个固定 96px 的文本列：显示与编辑的正是 MSPDI 用的简写（`3FS+2D,5SS`），不引入新组件、不改行高与配色。

| 位置 | 文件 | 内容 |
| --- | --- | --- |
| 状态 | `apps/web/store/project-plan.store.ts` | 计划数据改为按项目缓存：`dependencies`、`expressions`、`loaded`；新增 `fetchPlan`／`createDependency`／`removeDependency`／`savePredecessors`，写后有变化才 `bumpVersion()`（删除关系保留日期，按 §28.3 不 bump） |
| 连线 | `apps/web/components/gantt-chart/chart/dependency-layer.tsx` | 改为读 store，不再自己请求；建链/删链统一走 store，两处 UI 共享同一份数据 |
| 单元格 | `apps/web/components/gantt-chart/sidebar/issues/block.tsx` | 只读态显示表达式，空值显示“—”；点击变输入框（Enter 提交、Esc 取消、失焦提交）；格式错误按后端 `{error}` 提示，例如“工作项不能依赖自身” |
| 表头 | `apps/web/components/gantt-chart/sidebar/root.tsx` | 在“工期”左侧加 96px 表头“前置任务”，与列宽对齐 |
| 开关 | `components/gantt-chart/root.tsx` → `chart/root.tsx` → `chart/main-content.tsx` → `sidebar/root.tsx` → `sidebar/issues/sidebar.tsx` | 逐层透传 `showPredecessorColumn`；工作项甘特传 `true`，Epic 甘特传 `false` |

口径：

1. 单元格宽度固定、文本右对齐单行截断，长表达式靠 `title` 显示全文；左栏整体 360px 不变。
2. 表达式与连线是同一份数据的两种视图：拖连线建立的关系会立刻出现在左栏，改左栏表达式会立刻重画连线。
3. 保存成功后若服务端推后了任务，返回 `changes` 非空即刷新所有日期相关视图；格式错误不落库、不改日期。

验证结果：`tsc --noEmit`（apps/web）目标文件 0 错误；`oxlint`（store + 连线层 + 单元格）0 warnings，0 errors；`oxfmt` 已格式化。仍未做：表头“＋”任意增删列与列配置持久化、`batch_id` 撤销、`plan_version` 乐观锁、MSPDI 导出、列表／看板订阅刷新令牌。


### 28.9 P3-d 计划层收口：MSPDI 导出、版本锁与撤销（v1.28）

第四批只补“能交付出去”的三块能力，仍然不动甘特外观：导出给客户／甲方、多人同时改不打架、改错了能回退。

| 能力 | 后端 | 前端 |
| --- | --- | --- |
| MSPDI 导出 | `plane/utils/plan_mspdi.py` 纯函数 `build_mspdi(tasks, links, calendar, project_name)`；`GET /projects/<id>/plan/export/` 返回 `application/xml` 附件，带 `X-Plan-Version` | 甘特头部“导出 MS Project”按钮，按 blob 下载 `project-<id>.xml` |
| 版本锁 | `Project.plan_version`；每个写接口从 `request.data.plan_version`／查询串取期望值，不匹配回 409 `{error, version}` | store 的 `write()` 统一带令牌，成功采纳新版本，409 采纳服务端版本并强制重取后提示“计划已被他人修改，已刷新” |
| 撤销 | `PlanChangeBatch`（`batch_id`、`kind`、`payload`、`undone_at`）+ `POST /plan/batches/<uuid>/undo/` | 连线删除与左栏保存的 toast 都带“撤销”动作 |

导出字段口径（与 §26 的日期精度一致）：

1. `DefaultStartTime=08:00:00`、`DefaultFinishTime=17:00:00`，`DurationFormat=7`（天）；
2. `RELATION_TYPE_CODES = {FF:0, FS:1, SF:2, SS:3}`，`LinkLag = lag_days × 4800`（十分之一分钟，1 天 = 8 小时 = 4800）；
3. 工期／工时写 `PT{n×8}H0M0S`，零工期即里程碑（`Milestone=1`、`PT0H0M0S`）；摘要行 `Summary=1` 并带 WBS／OutlineNumber／OutlineLevel；
4. 无日期任务输出空 `<Start></Start>`，无完成日期用开始日期兜底，保证 XML 良构不丢行。

撤销批次只回放“日期、边”两类事实：`{dates:[{issue_id,start,finish}], delete_dependencies:[id], restore_dependencies:[{source,target,relation_type,lag_days}]}`；撤销后重新 bump 版本，别的视图照样刷新。

跨视图一致性：`IssueLayoutHOC` 订阅 `projectPlan.version`，非 GANTT 布局（列表／看板／日历等）在版本变化时用 `useIssuesActions(storeType).fetchIssues("init-loader", …)` 重取；甘特内已有自己的刷新路径，不重复拉取。

验证结果：

1. `pytest test_plan_mspdi.py + test_plan_expression.py + test_plan_schedule.py` → 49 passed；
2. `manage.py check` 0 issues；`makemigrations --check --dry-run` No changes detected；`ruff` 六个后端文件 All checks passed；
3. `tsc --noEmit`（apps/web）改动文件 0 错误；`oxlint` 六个前端文件 0 warnings 0 errors；`oxfmt` 已格式化。

仍未做（下一批唯一剩余项）：表头“＋”任意增删列与列配置持久化（ClickUp 式）。当前“前置任务”列由 `showPredecessorColumn` 固定开关控制，列顺序与宽度尚无用户级配置；这条要落到 §22 的字段体系里一起做，避免先做一个读不到自定义字段的空壳。

### 28.10 P3-e 字段库与可配置列（v1.29，§28.9 遗留项已补）

这一批把“＋”从空壳做成真东西：先有字段，再有列。

| 层 | 文件 | 内容 |
| --- | --- | --- |
| 字段定义 | `db/models/plan.py` `IssueCustomField` | 项目级字段：名称、类型（text／number／date／select／member）、下拉选项、列宽、排序、是否进甘特；同名唯一、单项目上限 50 |
| 字段值 | `db/models/plan.py` `IssueCustomFieldValue` | `issue + field` 唯一，值统一存 JSON，按类型解释，不为每种类型加列 |
| 列布局 | `db/models/plan.py` `PlanColumnPreference` | 按“项目 + 用户”存 `[{key, width, visible}]`，key 可为 `name/predecessors/duration/assignees/dates` 或 `field:<uuid>` |
| 接口 | `app/views/plan/fields.py` | `GET/POST /plan/fields/`、`PATCH/DELETE /plan/fields/<id>/`、`GET/PATCH /plan/field-values/`、`GET/PATCH /plan/columns/` |
| 表头 | `components/gantt-chart/sidebar/plan-columns-menu.tsx` | 贴在表头最后的“＋”：勾选即显隐列、可新建字段（名 + 类型）、可删字段，全部贴着表头展开，无弹窗 |
| 行内 | `components/gantt-chart/sidebar/issues/block.tsx` | 自定义列按存下来的宽度渲染；文本／数字／日期点一下就地输入（Enter 提交、Esc 取消、失焦提交），下拉用原生 select 选中即写；写入乐观更新，失败回滚并 toast |

口径与约束：

1. 字段值写入不动 `plan_version`——它不改日期、不触发重排，也不进撤销批次。
2. 列宽写回字段定义（`PATCH /plan/columns/` 里同步 `IssueCustomField.width`），别人第一次打开拿到同一宽度；显隐仍按人存。
3. 值按类型校验：数字、`YYYY-MM-DD`、下拉值必须在选项内，越界直接返回中文错误而不是静默丢值。
4. 删字段连带删值并把它从列布局里摘掉，避免留下指向空字段的列。
5. “前置任务”列仍由 `showPredecessorColumn` 决定是否出现（Epic 甘特不显示），自定义列跟随同一开关。

验证：迁移 `0135_custom_fields_and_columns`；`manage.py check` 0 issues；`makemigrations --check` No changes detected；ruff 三个文件 All checks passed；计划单测 49 passed；前端 `tsc --noEmit` 改动文件 0 错误，`oxlint` 0 errors（5 条 perf 提示为既有规则风格）。

### 28.11 P3-f 列顺序拖拽（v1.30）

列的顺序也做成图形操作：表头每个列名可拖，拖到位松手即生效，与 ClickUp 的列头拖拽同感。

| 位置 | 文件 | 内容 |
| --- | --- | --- |
| 表头 | `components/gantt-chart/sidebar/root.tsx` | 列头按 `PlanColumnPreference` 顺序渲染并 `draggable`；拖起半透明、悬停目标高亮；落位后把列数组重排并 `PATCH /plan/columns/` 落库；失败回滚并 toast |
| 行内 | `components/gantt-chart/sidebar/issues/block.tsx` | 单元格改为“遍历列序渲染”：`predecessors` / `duration` / `field:<uuid>` 各一个渲染分支，宽度取列定义，因此拖完列后表头与行恒对齐 |

口径：

1. 名称列钉在最左，不参与拖拽（ClickUp 同样固定任务名）；其余列任意换位。
2. 列序属于 `PlanColumnPreference`，按用户存——A 调的顺序不影响 B。
3. `duration` 与 `predecessors` 是内置列，换位只是位移，不复制、不丢失其表达式输入与依赖连线。
4. 拖拽只改布局，不发计划写请求，因此不动 `plan_version`、不进撤销批次。

验证：`tsc --noEmit` 两个改动文件 0 错误；`oxlint` 0 errors（1 条既有 perf 提示）；`oxfmt` 已格式化。

### 28.12 P3-g 真实数据库联调（v1.31）

本机没有 Docker／Postgres，但这套代码自带 `plane.settings.single_user`：数据库换 SQLite、缓存换文件缓存、Celery 走 eager，不需要任何外部服务。于是用它在真实数据库上把接口跑了一遍。

运行方式（在 `apps/api` 下）：

1. `manage.py migrate --settings=plane.settings.single_user`（环境变量 `SECRET_KEY`、`DATA_ROOT` 指向 `apps/api/data`）；
2. `python scripts/plan_api_smoke.py` → 输出逐条 PASS/FAIL 与汇总。

脚本做的是端到端调用，不是单元测试：建用户／工作区／项目／三个工作项，然后用 DRF APIClient 打真实 URL。27 条断言覆盖：

| 组 | 断言 |
| --- | --- |
| 字段 | 建文本／数字字段 201；下拉无选项 400；同名 400；列表返回 2 条 |
| 字段值 | 文本写入回读一致；数字写 `abc` 被 400；数字 12.5 落库；批量取值按 issue 聚合 |
| 列布局 | 默认 `name/predecessors/duration`；拖拽后顺序原样保存；宽度回写字段定义；再读仍为新顺序；按用户存 |
| 依赖与排期 | FS+2 建链成功并推后后继日期；回包带 `version` 与 `batch_id` |
| 乐观锁 | 用旧版本再写返回 409，且回包带当前版本号 |
| 导出 | `Content-Type` 为 XML、含 `<Project`/`<Tasks>`、含 `08:00:00`/`17:00:00`、`Lag` 为 9600 |
| 撤销 | 撤销后后继日期回到建链前、新建的边被移除 |
| 删除字段 | 204，且列表里不再出现 |

结论：字段库、列布局、排期写入、版本冲突、撤销、MSPDI 导出在真实数据库上行为与设计一致；此前“只有静态检查”的风险已消除。仍未覆盖：浏览器端 UI 交互（拖端口、拖列头、单元格就地编辑）没有在运行中的前端里点过，只做到类型检查与逻辑对齐。

补充：`apps/web` 已用 `react-router build` 重新产出 `build/client`，`runserver --settings=plane.settings.single_user` 起在 `127.0.0.1:8000` 后首页 200，且产物里能查到 `field-values`、`/columns/`、“添加列”、“拖拽调整列顺序”四个新串，说明新前端确实被打进包并被服务端发出。浏览器内的真实点击（拖列头、拖端口、就地编辑）仍待人工过一遍——本机没有可长期在线的浏览器会话。

## 28.13 P1 排期引擎审计修复（v1.33）

审计（§审计复核记录）确认 P1-1～P1-5 成立，本批逐条修掉，并顺带把 P1-4 的前端调用点、P1-2 的响应格式一并收口。

### 28.13.1 FS／SF 的 Lag 基准

| 关系 | 旧实现 | 新实现（MS Project 口径） |
| --- | --- | --- |
| FS+0 | `next_working(finish + 1D)` | 同左 |
| FS+n（n≥1） | `shift(finish, n)`，少跨一次工作日 → FS+1 等于 FS+0 | `base = next_working(finish + 1D)`，再 `next_working(shift(base, n))` |
| SF+0 | 后置完成日 = 前置开始日当天（晚一天） | `base = prev_working(source.start - 1D)` |
| SF±n | 基准错位一天 | 从 `base` 起按整工作日 `shift`，再 `prev_working` 收敛 |

断言：前驱 1/13–1/15、FS+2 → 后继 1/20–1/21（原期望 1/19–1/20 作废）；2027-01-04（周一）–01-08（周五）单日任务，FS+0 → 1/11，FS+1 → 1/12，FS+2 → 1/13；前置 1/20 起、SF+0 → 1/19，SF+1 → 1/20，SF-1 → 1/18。

### 28.13.2 收敛判定与真环处理

- 循环体内先判 `if not changed: break`，再判签名，避免“已收敛但仍被判震荡”；
- 把**进入引擎时的状态**先塞进 `seen_signatures`，这样 A→B→A 两轮回到原点能被签名命中，而不是靠预算耗尽；
- 判定为 `oscillated` 时，把全部任务日期回滚到进入前快照，`changes` 为空——内存里也不留半成品；
- `plan_schedule.PlanOscillationError` 由 `plan_service.apply_reschedule` 在写库**之前**抛出；
- 视图层 `_oscillation_response()` 统一回 `409 {error, version, oscillated: true}`；依赖 POST／PATCH、前置表达式 PUT、recalculate 四处共用；
- 前端 `isStale()` 排除 `oscillated`（它不是锁过期，不能触发“被别人改过”的重同步语义），`base-gantt-root` 分别提示“依赖形成环，日期未改动”与“计划已被他人修改，已刷新”。

### 28.13.3 recalculate 的 pull 与事务

- `POST .../plan/recalculate/` 新增 `pull`（默认 `false`）：默认只后推，与 §26.5“单次操作不提前”一致；整项目重排才显式传 `pull=true`。回包带上 `pull` 便于前端确认语义；
- `apply_reschedule + record_batch + bump_plan_version` 收进同一个 `transaction.atomic()`，中途失败不会出现“日期变了但没有批次可撤销”；
- 前端 `ProjectPlanService.recalculate(slug, pid, {planVersion, pull})` 带锁令牌；store 新增 `recalculate(slug, pid, pull)` 走 `write()` 通道（采纳新版本 → 刷新 → changes 非空才 bump），`base-gantt-root` 拖动后改调它，不再直连 service 而丢掉版本号。

### 28.13.4 验收

- `pytest test_plan_schedule / test_plan_expression / test_plan_mspdi`：**53 passed**（新增 FS+1／FS+2 区分、SF±1、正常收敛不报震荡、真环回滚断言）；
- `ruff check` 与 `manage.py check`：通过；
- `scripts/plan_api_smoke.py`（`plane.settings.single_user`）：27 条断言全 PASS，含 FS+2 推后、409 版本冲突、导出 `08:00/17:00` 与 `Lag=9600`、撤销恢复；
- `tsc --noEmit`：目标文件 0 错误（仓库既有 6 条 `+types/root`、`setPassword` 等历史错误仍在）；
- `react-router build` 重建 `build/client` 成功。

## 28.14 WBS 大纲号（v1.34）

### 28.14.1 口径

- 编号由**后端派生**，随计划接口一起下发：`GET .../plan/dependencies/` 增加 `outline`，形如 `{"1":"1","2":"1.1","3":"2","5":"3"}`（键是 `sequence_id`）。
- 算法与 MSPDI 导出共用一个实现（`plan_mspdi.outline_numbers` → 内部 `_outline`）：按 `parent_id` 建树、同层按 `sequence_id` 升序、根节点从 1 起编号，子节点拼接父前缀。界面与导出因此不可能对不上。
- 前端 `ProjectPlanStore` 增加 `outline` 状态与 `getOutline(projectId, sequenceId)`，左栏 `wbs` 列渲染编号（无编号显示“—”），并在“＋”菜单里可开关（此前只在字典里占位）。

### 28.14.2 验收

- 接口实测（单用户 SQLite 实例，项目 2222）：`outline = {"1":"1","2":"1.1","3":"2","5":"3"}`，与父子关系一致（2222-3 是 2222-1 的子项）。
- 界面列表头与单元格逐列同起点同宽：`持续时间` 表头与行内 `1 day` 单元均为 `left=429.33, width=64`；`前置任务` 表头与行内值均为 `left=493.33, width=96`；勾选“开始日期”后新增列 `left=248, w=92` 与表头一致——此前“表头与数值错位”已消除。
- `ruff` / `manage.py check` 通过；`test_plan_mspdi` 10 项通过；`react-router build` 成功。

### 28.14.3 遗留

本机 `127.0.0.1:8000` 实例在服务重启后，甘特左栏停留在骨架屏（`issues`、`plan/*` 接口均为 200，右侧条已渲染；切回基线构建同样复现），属于本机 SPA 水合环境问题（控制台稳定出现 React #418），与本次改动无关，另行单独排查。

## 28.15 P2 批次：摘要落库、里程碑口径与导出权限（v1.35）

### 28.15.1 摘要行日期落库

- 此前 `rollup_summaries()` 只在内存里重算父项日期，从不回写数据库：拖动子项后界面上的汇总条会跟着变，刷新就回到旧值，导出也不对。
- 现在 `apply_reschedule()` 在 rollup 前记下所有摘要行的 `(start, finish)`，rollup 后由 `plan_schedule.collect_summary_changes()` 产出 `reason="摘要汇总"` 的 `PlanChange`，与普通变更一起进同一个事务落库。
- 写范围同时收紧：`_with_ancestors()` 把被拖动工作项的**所有祖先**加入可写集合（父项是摘要行，必须跟着更新），其余行仍不写，避免覆盖并发编辑。
- 只有日期真变了才产出变更，未变的摘要行不写库、不进撤销批次。

### 28.15.2 里程碑只认显式标记

- `PlanTask` 新增 `milestone: bool = False`，MSPDI 导出改为 `milestone = task.milestone`。
- 原因：Plane 里“开始 = 截止”表达的是**一天**的任务（8 小时工作日），而旧逻辑把它当作零工期里程碑导出，在 Project 里会变成错误的菱形节点、工期 0。
- 测试同步改写为两条：显式标记 → `Milestone=1`、`Duration` 为 PT0H0M0S；未标记的当天任务 → 普通任务、工期 8 小时。

### 28.15.3 导出权限与前端容错

- `GET .../plan/export/` 权限由 `ADMIN/MEMBER/GUEST` 收紧为 `ADMIN/MEMBER`：整份计划 XML 属项目计划数据，访客不应导出。
- `ProjectPlanStore.fetchPlan` 失败不再清空 `dependencies / expressions / outline`：网络抖动不该让连线、前置任务和 WBS 一起消失；只有首次加载失败才置 `loaded = true`（空计划是合法状态），否则保持上一份数据。

### 28.15.4 验收

- `test_plan_schedule` + `test_plan_mspdi` + `test_plan_expression` 共 56 项通过（新增摘要变更 2 项）。
- `plan_api_smoke.py` 全量通过（含导出 08:00/17:00、LinkLag 十分之一分钟、撤销批次还原）。
- `ruff check`、`manage.py check` 通过；`react-router build` 重建成功；本地 `127.0.0.1:8000` 已按新代码重启。

### 28.15.5 收尾项

- **pull 开关按字面解析**：`bool("false") == True`，字符串形式传参会把“只往后推”变成“整项目重排”。改为白名单解析 `1/true/yes/on`。
- **pull 的起点下限**：`apply_reschedule` 现在把项目现有最早开始日作为 `min_start` 传给引擎，压实时不能把任务推到早于项目开工日。
- **单用户缓存目录随 DATA_ROOT**：`local.py` 的 `CACHES["default"]["LOCATION"]` 由 `BASE_DIR/data/cache` 改为 `DATA_ROOT/cache`，与数据库、上传目录同源，换数据目录不会再读写到旧位置。
- **字段库请求去重**：甘特左栏每行 `useEffect` 都会请求字段库，首屏 N 行并发时会打出 2N 个请求。`ProjectPlanStore` 增加在途 Promise 表，同项目后来者复用同一份结果；`reset()` 时清空。
- 实测表头顺序与几何（项目 2222，勾选 WBS 后）：`工作项 → WBS(left=100,w=64) → 持续时间(left=164,w=80) → 前置任务(left=244,w=96)`，四段首尾相接无缝隙，说明表头与行共用同一宽度来源、错位不再复现。

### 28.15.6 “＋”菜单的面板度量（对齐 Plane 弹层）

- 实测面板：`left=116 → right=364`，与触发按钮右边界 364 齐平（`right-0`）；宽 248、圆角 6px、边框 0.667px（`border-[0.5px] border-strong`）、内边距 4px、底色 `bg-surface-1`、阴影 `shadow-raised-200`。
- 菜单三段结构：`内置字段`（8 项复选，默认勾选 前置任务／持续时间）→ `自定义字段`（空态“暂无字段”）→ `新建字段`（输入框 + 类型下拉 + “创建并显示”）。
- 左栏行单元格对内置列的渲染逐项实现：日期取 `start_date/target_date` 前 10 位、责任人取首位成员并 `+N` 折叠、状态带色点、优先级走 `PRIORITY_LABELS`、WBS 取 `getOutline()`，空值统一显示“—”（`text-tertiary`）。

### 28.15.7 类型检查清零

- `apps/web` 全量 `tsc --noEmit` 此前有 6 条历史错误，与计划改造无关但会掩盖新错误，本次一并修掉：
  - 项目页面漏导入 `TSearchEntityRequestPayload`（TS2304）。
  - `AuthService` 缺 `sendResetPasswordLink` / `setPassword`：单用户版本后端已删除 forgot/set-password 端点（见 `plane/authentication/urls.py` 注释），但注册、找回密码页面仍在引用。补同名方法，调用时返回明确中文提示，而不是 `TypeError: not a function` 让页面白屏。
  - `forgot-password` 的 `catch` 参数补显式类型（TS7006）。
- 复跑结果：`tsc` 无输出（全量清零），`react-router build` 成功。

### 28.15.8 左栏宽度策略与横向滚动（“跑出去了”终版）

**问题**：列一多，左栏要么固定 360 把内容画到时间轴上，要么按列宽总和加宽到 864 直接把时间轴挤出视口（681px 视口下侧栏 864 全屏）。

**定稿规则**（三档，全部由列数与容器宽度算出，不写死）：

1. 期望宽度 `desiredWidth = max(360, 28 + 名称列 + Σ开启列宽)`。
2. 上限 `maxWidth = max(360, ⌊容器宽 × 0.55⌋)`；侧栏宽 `sidebarWidth = min(desiredWidth, maxWidth)`。时间轴至少留 45%。
3. `desiredWidth > sidebarWidth` 时，左栏内容层 `overflow-x: auto; overflow-y: clip`，列在栏内横向滚动；其余情况 `overflow-hidden` 兜底。

**关键技术点**：横向滚动层必须用 `overflow-y: clip` 而不是 `hidden`——`hidden` 会让该层成为纵向滚动容器，表头 `sticky top-0` 就会相对它定位而失效；`clip` 不产生纵向滚动容器，表头仍相对 `#gantt-container` 粘顶。

**“＋”定位**：从表头里的 `absolute right-1` 改为正常流里的 `sticky right-1 w-7`，横向滚动时贴在可视右缘不跑走；容器加 `bg-surface-1` 不透明底，避免与滑过其下的列标题叠字。宽度 28px 与行尾 `pr-7` 一致，列与行仍然对齐。

**实测**（视口 681，9 列全开）：

| 项 | 结果 |
| --- | --- |
| 侧栏宽 | 365px（= ⌊665 × 0.55⌋），未封顶时为 864 |
| 时间轴 | left 9 → right 673，宽 665，完整可见 |
| 内容滚动 | `clientWidth 364 / scrollWidth 864`，`overflow-x: auto` 生效 |
| 表头 sticky | 纵向滚 120px，表头 `top` 恒 173 = 容器顶，未被破坏 |
| “＋”吸附 | 横向滚 300px 后按钮仍在 `left 345 / right 365`，未随内容移走 |

**改动面**：`timeline` store 增加 `sidebarWidth` observable 并替换周/月/季度视图、拖拽助手、`block-row`、模块甘特里 8 处写死的 `SIDEBAR_WIDTH`；`sidebar/root.tsx` 用 `ResizeObserver` 订阅 `#gantt-container` 宽度；名称列标题 `truncate`，不再折成“作 项”。

**遗留**：拖拽 resize 的 `mouseX` 换算已改用 store 值，但本机后台标签 `requestAnimationFrame` 恒 0 帧，拖拽类交互未能实测，需前台窗口回归一次。

## 28.16 冲突可视化与开始约束（v1.36）

### 28.16.1 冲突不再是“回包里的 JSON”

`violations` 以前只出现在接口响应里，界面上既没有红线也没有提示，用户只能靠“日期没动”猜。现在一条冲突会同时落到三个位置：

| 位置 | 表现 | 数据来源 |
| --- | --- | --- |
| 时间轴连线 | 红色虚线（`stroke-dasharray: 4 3`），悬停 `title` 给出原因 | `conflicts[].link.id` 命中依赖 id |
| 左栏 | 「前置任务」单元格文字转 `text-danger-primary`，悬停同样是冲突原因 | `conflicts[].task_id` = 该行 `sequence_id` |
| toast | 建链／改表达式／拖动改期后，有冲突就转 `warning`，标题“已建立 X 依赖，但 N 处冲突”，不写“已重排” | 写入回包 `conflicts` |

回包结构（`_serialise_result`）：

```json
{
  "conflicts": [
    {
      "task_id": 2,
      "message": "Task 2 按 SF 会排到项目开始日 2027-01-20 之前，日期未写入",
      "link": { "id": "<dependency uuid>", "source": 1, "target": 2, "relation_type": "SF" }
    }
  ]
}
```

前端 `ProjectPlanStore` 把冲突存成“本次写入的结果集”（不是持久状态）：`getConflictForSequence`、`isDependencyConflicted` 两个选择器供左栏与 SVG 层使用，下一次写入会整体替换。

### 28.16.2 开始约束（ASAP｜SNET）

`Issue.plan_constraint` 早就在模型里、引擎也认（SNET → `anchor` = 当前开始日，只挡“被拉早”），但一直没有入口。

- 接口：`GET/PATCH .../plan/work-items/<issue_id>/constraint/`，body `{constraint: "ASAP"|"SNET", plan_version}`；SNET 且该行没有开始日期时 400（没有锚点就没有可锁的对象）；PATCH 成功后 bump `plan_version` 并回带整张 `constraints` 表。
- 下发：`GET .../plan/dependencies/` 增加 `constraints: {sequence_id: "SNET"}`，只列锁定的行，未出现即 ASAP——左栏不需要为每行再发一次请求。
- 界面：列字典新增 `constraint`（label 开始约束，88px），在“＋”里可开关；单元格点一下切换，锁定显示 `🔒 锁定`（`text-warning-primary`），未锁定显示 `↔ 尽快`（`text-tertiary`）。

### 28.16.3 验收

| 项 | 结果 |
| --- | --- |
| 单测 | 排期 28 条全过（新增 `test_sf_never_writes_before_project_start`） |
| 真实接口 | 临时项目「冲突验证」：B 锁定 01-20 起、A 01-20～01-21、建 `A SF B` → 回包带 `link{source:1,target:2,relation_type:"SF"}`，`changes` 为空，B 日期未被写 |
| 约束接口 | `GET constraint` → `{constraint:"SNET", anchor:"2027-01-20"}`；`GET dependencies` → `constraints={"2":"SNET"}` |
| 类型／构建 | `tsc --noEmit` 零输出，`react-router build` 成功，`ruff` 与 `manage.py check` 通过 |
| 界面 | 表头出现「开始约束」列，`＋` 菜单同步出现该项；行内单元格因本机 `requestAnimationFrame` 恒 0 帧停在骨架屏，红线／红字需在真实前台窗口回归 |

**遗留**：`conflicts` 只在本次写入内有效，刷新页面后不会重现——若要让“未解决冲突”长期可见，需要把冲突落库或每次进页面跑一次只读校验（当前刻意不做，避免把派生状态写进库）。

### 28.17 v1.37 导出封闭与左栏可调宽

**28.17.1 MSPDI 导出补全日历与自定义字段**（`plan_mspdi.py`）

- `<Calendars><Calendar UID=1>`：`WorkingCalendar.working_days` 按 `DayType`（1=周日…7=周六）写 `<DayWorking>`，工作日带 08:00-12:00 / 13:00-17:00 两段 `<WorkingTime>`；项目级写 `<CalendarUID>1</CalendarUID>`，每个 `<Task>` 同样带 `CalendarUID=1`。
- `<Exceptions>`：`holidays` 逐日写 `DayWorking=0`，`extra_working_days`（调休补班）写 `DayWorking=1` 并附工时。不写这段，Project 打开后会按“周一到周五”重算，跨节假日的工期会差几天。实测项目 2222 导出带出 44 条例外（2026 年节假日）。
- `<ExtendedAttributes>`：项目自定义字段按顺序映射到 `Text1…Text30`（`FieldID = 188743731 + i`），`Alias` 用字段本名；每任务按 `(sequence_id, field_id)` 取值写 `<ExtendedAttribute><FieldID/><Value/></ExtendedAttribute>`，列表值用「、」连接，空值不写。定义与取值由 `plan_service.custom_field_export()` 提供，导出视图统一传入。
- 实测：写 `阶段=EVT` 后导出，`ExtendedAttributes` 出现 `188743731 阶段`，任务「sss」带 `188743731=EVT`，`PredecessorLink` 正常（`复现步骤` 前置 UID 4 / Type 3）。

**28.17.2 左栏列宽拖拽**

- 每个列头右缘一个 `role="separator"` 手柄（`w-2 cursor-col-resize`，`aria-label="调整「列名」列宽"`）；按下即 `preventDefault + stopPropagation`，并把该列 `draggable` 关掉，避免触发列换位拖拽。
- `mousemove` 期间走 store 的 `patchColumnWidth` 乐观改宽（夹在 48–480），表头与行共用同一宽度源，所以一边拖一边对齐；`mouseup` 才一次性 `saveColumns` 落库，失败回滚并 toast。
- 左栏总宽仍受容器 55% 封顶：列调宽后如果超限，多余的宽度进栏内横向滚动，时间轴不被挤压。实测 WBS 64→144 后侧栏仍 365、`minWidth 944`、自身 `scrollWidth 944 / clientWidth 364`，`GET plan/columns/` 回读 `wbs 144`。

**28.17.3 联动改动提示**

- 拖动后 `recalculate` 回包 `changes` 非空时，除 bump 版本与重取外，toast 提示「已按依赖联动调整 N 项日期」，说明是被前置/后继关系带动的行；有 `conflicts` 时改走 warning 分支，不叠两条提示。

**28.17.4 验收**

| 项 | 结果 |
| --- | --- |
| 单测 | `test_plan_mspdi.py` 新增日历 7 天、假期/补班例外、扩展属性三段断言，与 `test_plan_schedule.py` 合跑 42 passed |
| lint | `ruff check` / `ruff format --check` 通过（`plane/utils/grouper.py` 的 `UUIDField` 未用为历史遗留，不在本批） |
| 导出 | 2222 项目真实导出：`weekdays=7`、`exceptions=44`、`extattrs=1`、任务带 `CalendarUID=1` 与 `PredecessorLink` |
| 前端 | `tsc --noEmit`、`react-router build` 通过；表头 8 个调宽手柄均渲染（各 8px），模拟拖动 WBS 后列宽 64→144、落库成功并已回滚为 64 |

**遗留**：`<Resources>`／`<Assignments>` 未做（要先把“人＝工作区成员、按人日历”的口径定下来）；自定义字段的 `Text` 映射只保证名字与值，Project 里显示为“文本1/文本2”再按 Alias 改名，需在真正的 Project Desktop 里再对照一次。

### 28.19 资源与成本明确不做（结论）

**28.19.1 决定**

- 不做资源池、资源日历、费率与成本汇总，也不在甘特／工作项侧新增任何“资源”概念。
- MSPDI 导出**不写** `<Resources>`／`<Assignments>`：导出文件只保留任务、WBS、日期、工期、四种关系＋Lag、日历与自定义字段。负责人在 Plane 里只是普通属性（左栏「责任人」列、详情页选择器），不被解释成可分配的工时资源。
- 已按此结论回滚过一次“补 Resources／Assignments”的改动，导出形态回到 v1.37 的形态。

**28.19.2 理由**

- 资源与成本的语义前提是“人 × 分配比例 × 费率 × 日历”，个人版没有这个口径，硬写 `Units=1`、`MaxUnits=1` 只是让 Project 里多出一列不会变化的数据，反而误导。
- 不写资源段，Project 打开后仍能正常看到计划结构、日期与依赖，只是没有“资源工作表”，与当前个人使用方式一致。

**28.19.3 影响**

- 导出不再有“资源视图／成本视图”，需要在 Project 里做资源分配时，由用户自己在 Project 中把人加上。
- 后续若要做资源，需先定口径（谁算资源、按人日历还是项目日历、费率从哪来），并重开本节。

### 28.20 计划层回归：接口级冒烟扩到 36 条

**28.20.1 脚本化**

`apps/api/scripts/plan_api_smoke.py` 在原有 27 条断言外补了本阶段新能力的检查，现共 **36 条**，跑在真实 SQLite 库上（临时工作区，跑完自删）：

| 分组 | 覆盖 |
| --- | --- |
| 字段与取值 | 建文本／数字／下拉字段、拒绝空下拉与重名、单格写入、类型校验、批量读取 |
| 列布局 | 默认列、拖拽换序落库、改宽回写字段定义、按用户隔离 |
| 依赖与排期 | `FS+2` 建链推后继、版本号与批次、过期 `plan_version` 409 且回带当前版本 |
| 读模型 | `dependencies` 回带 `outline`（大纲号）与 `constraints`（只列锁定行） |
| 开始约束 | `PATCH constraint` 切 SNET 并回带锁定集、切回 ASAP、无开始日时 400 |
| 导出 | XML 可解析、08:00／17:00、Lag 按十分之一分钟、`<Calendars>` 7 天、`<ExtendedAttributes>` 带中文别名与字段值 |
| 撤销 | 撤销批次恢复日期、删掉本次新建的边 |

**28.20.2 顺手修的两处**

- 脚本原先每次跑都在本地库留下一个 `smoke-*` 工作区，现已加 `workspace.delete(soft=False)` 收尾，并清掉了历史遗留的 7 个空工作区。
- 断言里大纲号的键名按 DRF 序列化后的字符串形态兼容，避免“看起来失败其实是断言写错”。

**28.20.3 跨视图一致性现状**

- 列表／看板／日历共用 `issue-layout-HOC`，订阅 `projectPlan.version`，非甘特布局在版本变化时重取工作项；甘特自己重取。
- 数据侧已核对：`GET /projects/<id>/issues/` 返回的 `start_date/target_date` 与甘特写库结果一致（2222 项目：`sss` 2026-12-30～2027-01-05、`复现步骤` 12-23～12-28 等）。
- 视觉侧仍受本机自动化环境限制：该标签页 `requestAnimationFrame` 恒 0 帧，列表与甘特行区都停在骨架屏，因此“切视图后肉眼是否立即变”需要真实前台窗口回归一次。

**遗留**：概览页的“需要关注”桶与详情面板日期不订阅计划版本，拖动改期后若这两处正开着，要手动刷新才更新；按当前用法（拖动在甘特页、详情多为浮层）影响很小，暂不处理。

### 28.21 缺陷审计清单闭环（v1.41）

按审计表逐条修，截止本版已闭环 12 条，另 4 条经核对确认“文件在仓库中不存在”，不做改动（见 28.21.4）。

**28.21.1 P1 四条**

| 编号 | 问题 | 修法 |
| --- | --- | --- |
| P1-1 | Wiki 列表里的项目页点进 `/wiki/:id/`，后端只认 `page_kind="wiki"`，实测同页 `GET /pages/{id}/` 404、`GET /projects/{pid}/pages/{id}/` 200 | `WorkspacePage` 构造函数按 `page_ids`／`projects` 分流到 `ProjectPageService`，`getRedirectionLink()` 按 `project_ids?.[0]` 返回 `/projects/${projectId}/pages/${id}/` |
| P1-2 | 撤销不校验版本、不检测陈旧：批次把 B 推到 3/4，手工改到 3/30 后撤销仍 200，B 被静默改回 3/1 | `undo_batch` 增加 `expected_version` 与逐条日期比对，返回 `ok／missing／stale／conflict`；视图 409 带冲突清单且不写库；前端撤销带 `plan_version`（冒烟新增“过期版本被拒”断言） |
| P1-3 | SF 建链时 `allow_pull=True` 作用于全项目，A→B 建 SF 后无关的 C 从 2/1 被拉到 1/7 | 引擎新增 `pull_ids` 与 `can_pull()`，建链／改类型／表达式三处只把这条边的后置放进去；实测 E 由 2/15 拉回 2/8，C 停在 3/1 |
| P1-4 | 调休日导出 `08:0:00`／`13:0:00` 不是合法时间 | 改为 `08:00:00`／`13:00:00`，补“含 `working=True` 例外日”的导出测试（正则校验全部 `<FromTime>`／`<ToTime>` 形如 `HH:MM:SS`） |

**28.21.2 P2 五条**

| 编号 | 修法 |
| --- | --- |
| P2-1 | 日历搜索窗口由固定 4000 自然日改为 `max(4000, ⌈|lag|×7/5⌉+400)`，合法最大 Lag 3650 个工作日不再抛 ValueError |
| P2-2 | 字段 `width`／`sort_order` 走 `_clean_width`／`_clean_sort_order`，非法值回 400（实测 `"abc"` → 400 `width 必须是整数`） |
| P2-3 | CSV／JSON 导入把项目真实状态名传进 `validate_rows`，未知状态变成行错误，不再静默落 Backlog |
| P2-4 | 摘要行汇总从“只在重排时”扩到写路径与导出：工作项 PATCH 日期后 `rollup_parent_chain` 逐级重算父项，导出前 `rollup_summaries`。实测子项改到 6/1～6/3，父项同步 6/1～6/3 |
| P2-5 | `bool("false")` 统一走 `_as_bool`；日历 `list` 不再在 GET 里建默认日历（新建项目时已落库，老项目由引擎按默认周次回退） |

**28.21.3 P3 九条**

| 编号 | 修法 |
| --- | --- |
| P3-2 | 模板建项目整段包进 `transaction.atomic()`，半途失败不再留下半个项目 |
| P3-3 | 后端列白名单去掉 `dates`（前端字典本就没有），选中后不再错位 |
| P3-4 | 计划列标签改走 i18n（`common.gantt_column.*`，22 个语言文件同键），`getPlanColumnLabel` 取不到翻译时回退中文兜底 |
| P3-5 | `field:` 后必须跟合法 UUID，空串／乱码列直接丢弃（实测只剩 `name`） |
| P3-6 | Unsplash 代理改用 `params` 传参（`page=$1` 字面量与未编码 query 一并修掉），`requests.get` 加 10s 超时，异常回 502 |
| P3-7 | `MAX_ROUNDS` 跑满且最后一轮仍在变时置 `oscillated`，不再写半成品日期 |
| P3-8 | 页面列表 `ProjectPage` 注解补 `deleted_at__isnull=True` |
| P3-9 | Wiki 列表不再回 `description_html`（最多 300 页正文），`access` 只接受 0／1，其余回 400 |

**28.21.4 审计与仓库不一致的四条**

`P2-3` 的 `integrations/csv_import.py`、`P3-1` 的 `project/milestone.py`（仓库里没有任何 `Milestone`／`Release` 模型与 `released_at` 字段）在当前位置不存在，`P2-3` 按实际的 `app/views/integrations/csv_import.py` 修；`P3-1` 无对应代码，不改。审计里的行号是另一份代码的坐标，后续按“文件是否存在”先核一遍再动手。

**28.21.5 验证**

单测 65 条通过（`test_plan_mspdi` / `test_plan_schedule` / `test_plan_expression`），`manage.py check` 无问题，前端 `tsc --noEmit` 与 `react-router build` 通过，`plan_api_smoke.py` 全绿（新增 FF 建链→过期版本 409→撤销恢复 3 条断言）。

### 28.22 侧栏信息架构与甘特左栏交互（v1.42）

**28.22.1 导航层级**

| 入口 | 改前 | 改后 |
| --- | --- | --- |
| Wiki／客户／模板库 | 与首页并排挂在顶部静态组，读起来像全局功能 | 移进 `WORKSPACE_SIDEBAR_STATIC_PINNED_NAVIGATION_ITEMS_LINKS`，作为「工作区」分组的前三项（项目 → Wiki → 客户 → 模板库） |
| AI 聊天（`pi_chat`） | 顶部静态组末位 | 从静态组移除，由 `SidebarMenuItems` 固定插在「便签」下面；便签被关掉时放在个人项最前，
仍是全局入口 |

顶部静态组因此只剩「首页」，`WORKSPACE_SIDEBAR_STATIC_NAVIGATION_ITEMS` 字典本身不动，偏好设置与命令搜索仍按 key 工作。

**28.22.2 左栏列头与行错位**

三处一起改，缺一处就还会漂：

- 名称区从 `flex-grow truncate` 改为 `min-w-0 flex-grow truncate`。缺 `min-w-0` 时 flex 子项的最小宽度等于内容宽度，长标题会把右侧所有单元格一起顶出去——这就是截图里 `5 days`／日期逐行右移的原因。
- 表头行去掉 `justify-between gap-2`，与数据行统一为 `gap-0`；名称区补 `pl-1 pr-2`，与行内名称区同宽同内边距。
- 表头右端「＋」由 `sticky right-1 w-7` 改为 `sticky right-0 w-7`，正好等于数据行的 `pr-7` 留白，列头右缘与行内最后一列右缘对齐。

**28.22.3 左栏就地编辑**

开始日期、截止日期、责任人、状态、优先级都能在左栏直接改，不弹窗：

| 列 | 控件 | 写入 |
| --- | --- | --- |
| 开始日期／截止日期 | 点开即原生 `date` 输入（带 `showPicker`），选完提交 | `PATCH /issues/{id}/`，随后 `plan.recalculate` 带走后置项，再 `bumpVersion` 刷新时间轴与列表 |
| 状态 | 原生 select，左侧叠状态色圆点 | `PATCH { state_id }` |
| 优先级 | 原生 select（紧急/高/中/低/无） | `PATCH { priority }` |
| 责任人 | 原生 select，只列项目成员（`getProjectMemberIds`，回退工作区成员） | `PATCH { assignee_ids }`，单选 |

写入前先把值落到本地 `draftOverride` 再发请求，失败回滚，避免下拉框闪回旧值；列宽窄时用原生控件而不是自绘弹层，横向滚动容器里不会被裁掉。

**28.22.4 依赖端口与删除按钮停在原地**

`dependency-layer.tsx` 的 `boxes`／`boxBySequence` 原来用 `useMemo(..., [blockIds, getBlockById])`。拖动后 `block.position` 变了，而这两个依赖项引用不变，memo 不重算，端口圆点、连线、悬停的 `×` 就停在旧坐标。改法：

- 去掉 memo，每次渲染按当前 `block.position` 重建几何；`observer` 已经在订阅 `position`，位置一变就重画。
- 几何放进 `boxesRef`，`document.mousemove`／`mouseup` 监听只注册一次，通过 ref 读最新值，不再随几何重挂事件。
- 拖动结束顺手清掉 `chip`，避免 `×` 因鼠标离开路径前重渲染而残留。

**28.22.5 验证**

`packages/constants` 重新 `tsdown` 出 `dist`，前端 `tsc --noEmit`（先 `react-router typegen`）与 `react-router build` 通过，改动文件 `oxlint` 0 error（余 3 条既有 warning：`ResizeObserver` 变量名遮蔽、`map` 内对象展开），`D:\plane\apps\web\build\client` 已含新代码。可视对齐与拖动跟随只能在真实窗口确认，自动化标签页 `requestAnimationFrame` 恒 0 帧，甘特行区仍只渲染到骨架屏。

### 28.23 列菜单、下拉字段与连线编辑（v1.43）

**28.23.1 “＋”加列菜单换成 Plane 菜单**

原来是自己拼的 div 弹层：原生 `<input type="checkbox">`、原生 `<select>`、铺满整宽的实心蓝按钮。现改为 Plane 自己的 `Menu` 组件族：

| 部位 | 改前 | 改后 |
| --- | --- | --- |
| 面板／行／勾选 | 自绘 div + 原生 checkbox | `Menu` + `MenuContent` + `MenuLabel` + `MenuCheckboxItem` + `MenuSeparator` |
| 类型选择 | 原生 select | `Select` + `SelectTrigger` + `SelectList` + `SelectItem` |
| 按钮 | 自绘蓝底块 | `Button variant="primary"` + `variant="secondary"` |
| 新建字段区 | 面板内最后一段 | `MenuContent` 的 `footer`（在 `role="menu"` 外，输入不被菜单键盘导航吞掉） |
| 定位 | `absolute` 挂在 28px 宽的“＋”里 | `positionMethod="fixed"`，从 `#gantt-sidebar` 的 `overflow-hidden` 逃出来，列多横滚时面板不再被裁 |

勾选行设 `closeOnClick={false}`，可以连续开关多列而不必重开菜单。

**28.23.2 下拉字段的选项编辑器**

之前选「下拉」直接挡回去（“下一批开放”）。现在：

- 新建时类型选「下拉」，会多出一个选项输入，中英文逗号或换行都能切分；选项为空时按钮禁用，不发必然 400 的请求。
- 已有下拉字段在行尾有「选项」入口，点开在 footer 里改，保存走 `PATCH /plan/fields/{id}/ { options }`；清空会被后端 400 挡住。

**28.23.3 连线上的就地编辑条**

悬停一条依赖连线，在两行之间浮出一条紧凑控件：`FS｜SS｜FF｜SF`、Lag 数字（带 D 后缀）、删除 ×。不弹窗、不遮挡甘特条：

- 类型按钮点一下即 `PATCH /plan/dependencies/{id}/ { relation_type }`，返回带 `batch_id` 的 toast 可撤销；
- Lag 输入失焦或回车提交，正数延后、负数提前（工作日）；
- 位置钉在源／目标两条的几何中点，不跟鼠标跑；
- 鼠标移到控件上不会误关（180ms 延迟收起 + 进入取消）。

**28.23.4 验证**

`plan_api_smoke.py` 新增 6 条断言全绿：建带选项的下拉字段、改选项、拒空选项、改 Lag、改关系类型、边存在性检查；`tsc --noEmit` 与 `react-router build` 通过，`plan-columns-menu.tsx` `oxlint` 0 error 0 warning。菜单与编辑条的观感仍需真实窗口确认。

### 28.24 连线倒角与汇总行关系（v1.44）

**28.24.1 一半倒角、一半直角**

`relationPath` 先向两条条的外侧各走一截 `STUB`（14px）的短桩，再在缝隙里竖起一条线。当两条条的左端（或右端）几乎对齐时，`stubX` 与 `approachX` 落在同一个 x，中间那段是零长度；`buildPath` 求圆角半径时拿到 `outLength = 0`，直接走退化分支画成直角——所以一条连线一头圆、一头方。

修法：在 `relationPath` 里先判断两截短桩是否重合（差 < 1px），重合就合成 `起点 → 短桩 → 竖线 → 终点` 四个点，不再给零长段机会。

**28.24.2 汇总行的关系静默失效**

`reschedule` 遇到 `target.summary` 直接 `continue`（汇总日期由子项回滚），但不留任何痕迹。给 2222-1 这类有子项的行建 SS 后，日期完全不动，用户只看到「点了 SS 没反应」，无从判断是没生效还是排错了。

现在在进入循环前扫一遍所有指向汇总行的边，统一落一条冲突：

> Task 1 是汇总行，日期由子项汇总，SS 不会移动它；请在子项上建关系，或直接拖动子项

画布按冲突把连线画成红色虚线，toast 改为「已改为 SS，但这条关系没有生效」并带撤销。这是诚实暴露而不是新增限制：汇总行本来就排不动。

**28.24.3 验证**

单测 66 条通过（新增 `test_link_targeting_a_summary_reports_a_conflict`）；对 2222 项目只读重算，`changes` 为空且拿到 1 条汇总行冲突；`plan_api_smoke.py` 全绿；`tsc --noEmit` 与 `react-router build` 通过。




### 28.25 父项与子项：对齐 MS Project 的自动计划口径（v1.45）

MS Project 自动计划模式下，摘要任务的日期是**派生值**：开始 = 子项最早开始，完成 = 子项最晚完成，单元格不可编辑，拖它等于整组平移。改造前我们只有"汇总"这个动作，没有把"不可编辑、整组平移、增删即重算"补齐，于是出现三类现象：拖父项条弹回原位、父项日期能改但改完就跳回、子项删光后父项还挂着旧区间。

**28.25.1 后端：汇总值回到"待排"而不是留旧值**

`rollup_summaries` 与 `rollup_summary_from` 原来带 `if starts:` / `if finishes:` 守卫，子项一个日期都没有时父项保留上一轮的旧区间。现在改成：能汇总就写 min/max，汇总不出来就写空——父项回到"待排"，`collect_summary_changes` 也允许把空值计入变更，导出时不会带一个已经不成立的跨度。

**28.25.2 后端：子项增删归档都触发父链重算**

新增 `rollup_after_child_change(parent_ids)`（参数就是父项 id），接入六处触发点：

| 触发点 | 位置 |
| --- | --- |
| 新建子项（带 parent_id） | `serializers/issue.py` `IssueCreateSerializer.create` |
| 改父项（挂到别处 / 移走） | `IssueCreateSerializer.update`，新旧两个父项都重算 |
| 删除单个 | `views/issue/base.py` `destroy`，删之前先取父项 id |
| 批量删除 | `BulkDeleteIssuesEndpoint`，先 `values_list("parent_id")` |
| 归档 / 取消归档 | `views/issue/archive.py` |
| 批量归档 | `BulkArchiveIssuesEndpoint` |

汇总时排除 `archived_at` 非空的行，与 `load_plan` 的口径一致。

**28.25.3 后端：给汇总行加写护栏**

- `IssueCreateSerializer.validate`：PATCH 日期打到有子项的行，返回 400「这是汇总行，日期由子项汇总；请改子项的日期」；
- `IssuePlanConstraintEndpoint.patch`：给汇总行锁 SNET 返回 400「开始日由子项汇总，不能锁定」。

两道护栏都是为了不再出现"200 但值跳回去"的假成功。

**28.25.4 前端：拖父项条 = 整组平移**

新增 `issue-layouts/gantt/summary-drag.ts`：`collectDescendantIds` 递归取后代，`getShiftInDays` 先看开始日再看截止日的位移，`expandSummaryUpdate` 把位移加到每个**叶子**上（中间层交给服务端父链重算，写进去也会被覆盖）。`updateBlockDates` 先展开再写，父项自己不参与写入。

**28.25.5 前端：左栏父项只读**

- 开始 / 截止日期格：有子项的行渲染成文本，空值显示「由子项汇总」，提示语说明"改子项的日期"；
- 「开始约束」列：父项显示灰色「— 自动」，`cursor-not-allowed`，点击弹提示而不是发请求；
- 状态、责任人、优先级、自定义字段对父项照旧可改——它们是任务自身的属性，不是派生值。

**28.25.6 验证**

`plan_api_smoke.py` 新增 5 条断言：建子项后父项汇总、PATCH 父项日期被拒、父项锁 SNET 被拒、删除子项、父项回到待排（全绿）；`test_plan_schedule.py` 新增「子项全无日期 → 父项清空」与「部分子项无日期 → 按有日期的汇总」两条（33 passed）；`tsc --noEmit` 与 `react-router build` 通过。

**28.25.7 未纳入本批**

`task_mode: auto | manual` 还没做——那是 MS Project 的 Task Mode，需要新字段、migration、左栏开关与导出 `<Manual>`，属于新增能力，等确认范围后再动。摘要条的视觉区分（MS Project 的黑色托架）也还没做。

### 28.26 Task Mode 与摘要条视觉（v1.46）

MS Project 的父任务逻辑有两根支柱：父项日期是派生值（§28.25 已对齐），以及每个任务可以选择**自动计划 / 手动计划**。这一节补上第二根，并给汇总条一个能一眼认出的样子。

**28.26.1 数据模型**

`Issue.plan_task_mode`：`AUTO`（默认）｜`MANUAL`，migration `0136_issue_plan_task_mode`。与 `plan_constraint` 同构——它描述的是"这行的日期归谁管"，不是又一份日期副本。

**28.26.2 引擎语义**

- `PlanTask.manual`；`reschedule` 遇到手动计划的目标行直接跳过，但**照旧报一条冲突**：「Task N 是手动计划，日期不会被自动调整，FS 只记录不推动；改成自动计划或手工挪它」。静默不动最难排查，所以宁可多说一句。
- 手动计划的行仍然**可以作为前置驱动别人**：它是固定锚点，后继照它的日期算。SF 反向顶前置时，如果前置是手动行，同样只报冲突不移动。
- `rollup_summaries` / `rollup_summary_from`：手动计划的父项**不进汇总**，保留人填的日期；但它自己的父项仍按它现在的位置汇总。
- 写护栏按模式放行：自动计划的汇总行照旧拒绝 PATCH 日期与 SNET；手动计划的汇总行两者都允许。

**28.26.3 接口**

- `GET /plan/dependencies/` 增加 `modes: { sequenceId: "MANUAL" }`，只在偏离默认时下行，和 `constraints` 一个口径。
- `PATCH /plan/work-items/{issue_id}/task-mode/` 切换模式，带 `plan_version` 锁；转成手动但没填日期时返回 400（否则这行会从甘特上消失）。

**28.26.4 导出**

MSPDI 增加 `<Manual>1</Manual>`。位置有讲究：MSPDI 的 `<Task>` 是严格顺序，`Manual` 必须紧跟 `<Name>`、在 `<Type>` 之前（用 MPXJ 写一份探针 XML 确认过），否则 Project 会拒收。

**28.26.5 左栏与画布**

- 新增内置列 `task_mode`（计划模式）：`⚙ 自动`／`🖐 手动`，点一下即切换并 toast 说明后果；后端 `BUILTIN_COLUMN_KEYS` 与前端 `PLAN_BUILTIN_COLUMNS` 两边都登记，默认可见。
- 只读门控从"有子项"收紧成"有子项且自动"：手动计划的父项日期格重新可编辑，"开始约束"列也恢复可用。
- 拖拽：拖自动汇总行仍是整组平移；拖手动父项只挪自己（它的日期是真的）。
- 甘特条：汇总行改画 MS Project 式**托架**——一条横线加两端下垂的短竖，用 `bg-current` 跟随主题，名字贴在托架右侧；手动计划的父项后缀「（手动）」。

**28.26.6 验证**

`plan_api_smoke.py` 新增 5 条：切手动、`modes` 下行、导出带 `<Manual>1</Manual>`、FS 指向手动行报冲突且日期不变、切回自动后从 `modes` 消失（全绿，共 50 条）。单测 73 条通过，新增「手动行不被推」「手动行仍驱动后继」「手动父项不进汇总」「Manual 紧跟 Name」「自动行写 Manual=0」。`tsc --noEmit`、`react-router build` 通过；`@plane/i18n` 22 个 locale 同步补齐 `gantt_column.task_mode`（`sync:check` 全绿）。导出的 2222 项目 XML 用 MPXJ 回读正常（5 个任务、父项 12-01～12-25 汇总正确）。

**28.26.7 还没做**

手动计划行与子项日期不一致时，MS Project 会打红色波浪提示；我们暂时不做这个标记。摘要条托架的观感需要真实窗口确认。

### 28.27 界面文案全面汉化（v1.47）

Plane 的 i18n 只覆盖了一部分组件，大量 toast、空状态、校验提示是硬编码英文；甘特的表头还把月份、星期、季度写死在 `data/index.ts` 里。切到简体中文后，这些地方仍然显示英文。

**28.27.1 甘特表头改用 Intl 生成**

月份、星期、季度不再是常量数组，而是按当前语言现算的取值器：

- 月视图标题：`2026年12月`（英文仍是 `December 2026`）
- 月视图星期行：`日 一 二 三 四 五 六`（英文仍是 `Sun Mon ...`）
- 季度视图：`第一季度` / `1月-3月`（英文 `Jan - Mar`）
- 日期预览：`2026年12月5日`、时间 `08:00`（英文保留 `Dec 5, 2026`、`08:00 AM`）

实现上让 `weeks/months/quarters` 的三个字段变成按语言缓存的 getter，调用方一行都不用改，切换语言后下次访问即生效。中文的 `weekday short` 是「周日」三个字，塞进 20px 的月视图格子会挤，所以中文取窄体「日」。

**28.27.2 硬编码英文按上下文落到中文**

清掉了 200 多个文件里约 640 处英文文案，覆盖：

- 全套 toast（`Cycle created successfully.` → `周期已创建。`、`Error!` → `出错了`）
- 活动流的动词短语（`set the state to` → `将状态改为`，`converted X to an epic` → `将 X 转为史诗`）
- 筛选/分组/视图切换的标签（`List Layout` → `列表视图`）
- 归档页、空状态、确认弹窗、成员角色（`Admin` → `管理员`）
- 主题与外观（`Dark mode` → `深色模式`）、个人资料侧栏（`Assigned` → `指派给我`）
- 登录/工作区选择页（`Sign out` → `退出登录`）
- 引导流程（角色、领域、功能导览）
- 密码强度提示（`Password is weak` → `密码强度偏弱`）

替换时只动字符串字面量与 JSX 文本，跳过 `===`、`case` 等判断值，避免把枚举和逻辑判断一起改坏——中途确实踩到过一次：批量替换把 TS 的 `Partial<T>` 当成筛选标签换成了「部分匹配」，`tsc` 立刻报错，已回退并对这类短词改为按文件限定替换。

**28.27.3 有意保留英文的地方**

`GitHub / GitLab / Slack / Sentry / Unsplash / Jira` 等外部产品名，`WBS / URL / CSV / XLSX / JSON / IdP / JWKS` 等通用缩写，以及 `name@company.com`、`https://…` 这类占位样例。这些译成中文反而难认。

**28.27.4 验证**

`tsc --noEmit` 通过、`react-router build` 通过、`@plane/blocks` 重建通过。汉化范围为 `apps/web` 与 `packages/blocks` 的用户可见文案；`packages/propel` 是发布在 npm 上的组件库，不在本次改动范围内。

### 28.28 计划写入不再整页重取：修掉拖动后的闪烁与视图重建（v1.48）

**28.28.1 现象与根因**

拖动一次甘特条，整张图闪一下，时间轴回到默认位置，展开状态也丢了。根因不在拖动本身，而在拖动之后的收尾：

1. `updateBlockDates` 调用 `recalculate`，拿到 `changes` 后执行 `bumpPlanVersion()`，再显式 `fetchIssues("init-loader", …)`；
2. 甘特根组件的初始化 effect 把 `planVersion` 放进了依赖数组，版本号一变就再跑一次 `fetchIssues("init-loader", …)`；
3. `fetchIssues` 的第一件事是 `clear()`——把 `groupedIssueIds` 置空、`paginationOptions` 清掉、在途请求 abort；然后把 loader 设成 `init-loader`；
4. `IssueLayoutHOC` 看到 `init-loader` 或 `issueCount === undefined` 就直接返回骨架屏，于是**整个布局（含甘特时间轴）卸载**；
5. 重新挂载后 `initGantt()` 再跑一遍，时间轴回到默认位置、行区重建、滚动与展开状态清空——用户看到的就是"闪一下、画面被切换"。

也就是说：一次改日期付出了"清空列表 + 重建整棵布局"的代价，而它只需要改几行的 `start_date/target_date`。

**28.28.2 改法：重排结果就地写回缓存**

计划 store 新增 `applyChangesToIssues(changes)`：按 `sequence_id` 把重排结果映射回 `issuesMap`，直接 patch 工作项的 `start_date / target_date`。引擎返回的 `changes` 已经包含它写过的每一行（含汇总行），所以不需要再取一次列表。

调用点覆盖全部写入口：拖动工期、建立/修改/删除依赖、改前置任务表达式、切约束、切计划模式、整项目重算、撤销。

同时删掉三处整页重取：

- 甘特根组件初始化 effect 移除 `planVersion` 依赖（只在挂载与切换视图时取数）；
- 拖动后的 `fetchIssues("init-loader")` 三处全部删除，只保留"计划已被他人修改"这一条真需要重新获取的分支（乐观锁过期时本地数据确实已陈旧）；
- `IssueLayoutHOC` 里"版本号变化就让非甘特视图重取"的 effect 整段移除——每个视图的根组件本来就自己负责首次取数，日期已就地更新，没有必要再拉一遍。

依赖环（oscillated）分支也不再重取：引擎整体回滚、库里日期没动，界面自然也不用动，只弹提示。

**28.28.3 左栏内联改日期：写接口同时更新缓存**

左栏单元格过去用 `issueService.patchIssue` 直连接口，靠"版本号 → 整页重取"把时间轴上的条刷出来。整页重取拿掉后，这条路必须换成 store 的 `updateIssue`（先更新缓存再发 PATCH），否则日期改了、条不动。日期类字段写完照旧触发一次 `recalculate`，重排结果同样就地写回。

**28.28.4 顺带修掉撤销的冲突判定方向**

写冒烟用例时发现：撤销的乐观锁校验一直比对的是"这批写之前的日期"，而库里此刻停的应该是"写之后的日期"。后果是两头的错——真挪过日期的批次一撤销就误报 409；而在某些顺序下又会把别人的修改当成"没变"，静默盖掉（这正是 P1-2 描述的现象）。

现在批次里同时存两套日期：

- `start` / `finish`：写之前的日期，撤销时写回这两个；
- `after_start` / `after_finish`：写之后的日期，撤销前拿它跟库里的现值逐条比对，不一致就 409 + 冲突清单，不写库。

老批次没有 `after_*` 字段时退回用旧值比对（宁可多报一次冲突，也不静默覆盖）。撤销响应新增 `changes`，形状与重排一致，前端据此就地改动缓存，撤销同样不再闪。

**28.28.5 验证**

- `tsc --noEmit` 通过（先 `react-router typegen` 再 `tsc`）
- `react-router build` 通过
- 计划单测 73 passed
- 计划接口冒烟全绿，新增用例：`FS` 推后置项 → 批次记录日期 → 撤销 → 断言返回的回滚日期与库里恢复值一致，且撤销前误报的 409 不再出现

### 28.29 连线交互收敛与审计清单（P1/P2/P3）收口（v1.49）

**28.29.1 悬停编辑条只留删除**

过去鼠标停在连线上会弹出一排 FS/SS/FF/SF 按钮加一个 Lag 数字框，用户的核心诉求却只是"这条线画错了，删掉"。现在 `TEdgeEditor` 只保留 `{dependencyId, x, y}` 与一个 × 按钮：`RELATION_HINTS`、关系按钮组、Lag 输入、`handleUpdateDependency` 整段删除，`updateDependency` 也从 store 解构里摘掉。改关系和改 Lag 仍然在左栏"前置任务"单元格里做，那里有完整上下文。

**28.29.2 "连线是反的"：把方向写在界面上**

几何本身没错（FS 是前置右缘 → 后置左缘、SS 左→左、FF 右→右、SF 左→右），但连线没有文字，用户只能靠形状猜哪头是前置。现在连线 tooltip 与建链 toast 都按 `${前置 seq} → ${后置 seq} ${关系}` 输出，例如"已建立 3 → 2 SS 依赖"，方向一眼可核。

**28.29.3 四种关系建链后都要立刻对齐**

用户案例：`2222-3` SS 连 `2222-2`，计划模式是自动，但 `2222-2` 不动。原因不是引擎算错，而是写入时只有 SF 分支传了 `pull_issue_ids`，其余关系只推不拉——SS/FF/SF 的语义里后置需要"被拉早"，只推就永远看不见效果。现在依赖创建、依赖改类型/Lag、左栏前置表达式三条写入路径都对本条边的后置传 `pull_issue_ids`；范围严格限定在这一条边的后置，不会重演 P1-3 的"全项目 allow_pull 把无关行拽走"。

**28.29.4 SF 保护①放宽**

原逻辑规定"SF 反推落到项目开始日之前就写冲突、不写日期"。但 SF 的定义就是"后置在前置开始前收尾"，夹回项目开始日等于 SF 永不生效。现在只有非 SF 关系才夹取 `min_start`；SF 在本条边被明确允许拉早时照写，单测 `test_sf_never_writes_before_project_start` 换成 `test_sf_link_write_aligns_even_before_project_start`（断言 `finish < 项目开始日`、无 violation、changes 长度 1）。

四种关系的对齐已用临时脚本实测通过（12-21…12-25 五天窗口）：FS 12-28…01-01、SS 12-21…12-25、FF 12-21…12-25、SF 12-14…12-18。踩过一个坑：断言起初全 FAIL，是因为 2027-01-10 是周日、引擎按 4 个工作日算，改用日历自身函数算期望值才对齐——不是缺陷。

**28.29.5 P1：三处点击必 404**

导航链接与路由表逐条比对（以 `app/**/page.tsx` 实际清单为准）后确认三处死链：

| 位置 | 问题 | 处理 |
| --- | --- | --- |
| `workspace/sidebar/user-menu.tsx` | `/{workspaceSlug}/dashboards/` 无对应路由 | 删掉该菜单项（本产品无仪表盘页） |
| `settings/profile/sidebar/workspace-options.tsx` | `/invitations/` 无对应路由，单人版本就没有邀请 | 删掉入口，`MailOutline` 一并清掉 |
| `common/activity/user.tsx` 等 12 处 | `/settings/profile` 缺 `:profileTabId`，路由匹配不上 | 在路由表注册裸路径 `settings/profile` → 重定向到默认 `general`；顺带修掉 `workspace-wrapper` 里指向 `/invitations` 的按钮与整句英文说明 |

采用路由级重定向而不是逐个改链接，是因为 12 处散落在组件、活动流、成员列里，漏一个就还是一个 404；裸路径兜住之后，手输地址也不会白屏。

**28.29.6 P2：汉化补漏**

上一轮"全面汉化"扫到的是组件文案，漏在这几处硬编码：归档页数量 tooltip（`There are N work items in project's archived`）、个人主页三个浏览器标题（`Profile - Assigned/Created/Subscribed`）、周期分析的 `Burn-down / Burn-up`（改"燃尽图 / 燃起图"）、标签编辑的 `Oops!`、8 处 toast 标题 `Error`、斜杠命令 `To-do list`（三处：工具栏、菜单项、命令列表）、活跃周期升级页六条英文描述、4 处 `TODO: Translate here`（删除工作项/附件、工作项搜索结果、估点自定义）。

顺带发现 `actors-info.tsx` 的 `{time} ago` 也是硬编码，改成 `{time} 前`。

`TODO: Translate here` 现已全仓清零（`apps/web` 范围内计数 0）。

**28.29.7 P3：死代码与仓库卫生**

- `pages/dropdowns/actions.tsx` 的 `movePageModal` 是死 state：`usePageFlag` 硬编码返回 false，菜单项不渲染，也没有对应弹窗组件。整段删除，连带 `isMovePageEnabled`、`canCurrentUserMovePage`、"移动"菜单项与 `ExportOutline` 导入。
- 裁剪留下的未用变量：`project-actions-menu` 的 `isAdmin` 入参与 `ShareAltOutline`、`projects-list-item` 与 `tab-navigation-root` 里已经没人读的 `isAdmin` 计算、`gantt/blocks.tsx` 的 `duration`、`actors-info` 的 `workspaceSlug`。
- `ui-design-runs/`（2.3MB 的 `dhtmlx-gantt-10.1.0.tgz` + 27 张评审截图 + 原型 HTML）从版本库移除并加进 `.gitignore`。目录里是设计验证产物，不是产品代码。
- oxlint 配置补 `caughtErrors: "none"`：仓库里大量 `catch (_error)` 是上游写法，不该在自家 CI 里刷 60 多条噪音。

**28.29.8 验证**

- 计划单测 73 passed（含改写的 SF 用例）
- 计划接口冒烟 all smoke checks passed
- `react-router typegen` + `tsc --noEmit` 通过
- 全量 oxlint：0 errors（原 2 条是我用脚本批量替换时把 `packages/editor` 两个文件的 `n` 写成 `a` 造成的语法错误，已 `git checkout` 还原后改用逐处替换）

### 28.30 任务日历进排期、浮动时间与 WBS 落到属性面板（v1.50）

**28.30.1 任务级日历此前根本没生效**

用户问"任务日历不是属性里加过吗，不起作用吗"，答案是确实不生效——只有甘特底纹按 `calendar_id` 取色块是对的，真正算日期的地方全走项目默认日历：`plan_service.load_plan()` 的 `.only()` 没有 `calendar_id`，`PlanTask` 也没有日历字段，导出每行 `<CalendarUID>` 恒为 1。

修法是把日历跟着任务走：

| 位置 | 改动 |
| --- | --- |
| `PlanTask` | 新增 `calendar` 字段 |
| `reschedule` / `_boundary` | 依赖边一律用**后置自己的日历**算"跳非工作日、由工期反推"，SF 反推前置时用**前置自己的日历** |
| `plan_service` | 新增 `build_calendar_map(project_id)`（默认日历 + `{calendar_id: WorkingCalendar}`），`load_plan` 逐行注入 `calendar=` |
| `plan_mspdi` | `_calendar_block()` 参数化，按任务拆多份 `<Calendar>` 并逐行写 `CalendarUID` |
| 同上 | 顺带修掉同一 `<Task>` 内 `<Manual>` 被写两次 |

单测口径：后继在自己日历上算完成日、7 天日历忽略周末、任务日历覆盖项目日历；导出侧断言"任务拿到自己的 block 与 UID"、"`<Manual>` 每任务只出现一次"。

**28.30.2 浮动时间（Total Slack）只读派生**

用户明确"后推法作为排程方向不做，但浮动时间要显示"。因此排程仍然只前推，另算一次收敛：初始 `slack = max(0, wd(任务完成日 → 项目完成日) - 1)`，再按 `slack[前] = min(slack[前], slack[后] + 边余量)` 迭代到不动。边余量按四种关系分别取 `working_days_between(...) - 2 - lag`，`critical = slack <= 0`。摘要行与手动计划行不参与（MS Project 同口径）。

**28.30.3 WBS 与浮动时间进属性面板**

新增 `GET …/plan/work-items/<issue_id>/metrics/`，返回 `{wbs, wbs_level, total_slack_days, critical, reason}`；`reason` 是原因码（`not_scheduled` / `summary` / `manual` / `no_dates`），文案由前端按语言渲染，不在后端拼中文。前端在 `IssueDetailSidebarSections` 里加 `IssuePlanMetricsRows`：两行只读属性（WBS 编号 / 浮动时间），关键任务带红色「关键任务」标记，浮动为 0 时数字转红，不适用时显示对应的中文原因。取数依赖列了 `parent_id / start_date / target_date / calendar_id / updated_at`，所以改父项、改日期、换日历、换计划模式都会自动刷新。

**28.30.4 范围裁剪登记（用户逐条确认）**

| 项 | 结论 |
| --- | --- |
| 后推法作为排程方向 | 不做（只为算浮动做一次只读倒推） |
| 从完成日倒排 | 不做 |
| MSO / MFO / FNLT / ALAP 四种约束 | 不做，只保留 ASAP 与 SNET |
| 前置任务图形化编辑 tab | 不做，改关系仍在左栏「前置任务」单元格 |
| 工期写法 `2ed` / `1w` / `8h` / `30m` | 不做，只要工作日整数天 |
| 浮动时间 | 做，显示在工作项属性里 |
| WBS | 做，显示在工作项属性里 |

**28.30.5 验证**

- 计划域单测 62 passed（`test_plan_schedule.py` + `test_plan_mspdi.py`）
- 冒烟新增 2 条断言（手动行返回 `reason=manual`、自动行返回字符串 WBS + 整数浮动），`all smoke checks passed`
- `manage.py check` 无问题；本机真实项目「2222」抽查：汇总行 `reason=summary`、`111123` 浮动 2 天、`231` 浮动 0 天并标 critical，WBS 依次为 `1 / 1.1 / 1.2 / 2 / 3`
- `tsc --noEmit` 0 错；oxlint 0 error；`sync:check` 20 个语言 100%（新增 10 个 `plan_metrics.*` 键同步补齐）

---

## 28.31 计划交互五连补：里程碑、删摘要提子、自动链接、缩进快捷键、工期可键入

本节对应 v1.51。目标是让「在甘特里真的能把计划做出来」这件事闭环，不再需要绕到表单单据里改。

### 28.31.1 里程碑任务类型

- 新增 `Issue.is_milestone`（布尔列，迁移 `0137_issue_plan_is_milestone`）。与既有的 `milestone` 外键（交付里程碑分组）语义区分：前者是「这一行是一个时间点」，后者是「这一行归属哪个交付阶段」。
- 排程：里程碑固定工期 1 天、`start = finish`、锚点取开始日或完成日（都空则沿用原逻辑）。日期落在非工作日时取下一个工作日，不占可见工期。
- 甘特：画 45° 旋转的菱形 + 名称，代替条状块；左栏工期格显示 `0 天` 且不可编辑。
- 属性面板：`IssueMilestoneRow` 开关，切换即写库并 toast 回执，由 `write()` 通道统一处理版本与冲突。
- 导出：`<Milestone>1</Milestone>`、`<Duration>PT0H0M0S</Duration>`，`<Finish>` 用当日 08:00 而不是 17:00（一个时间点，不是一段）。
- 端点：`GET/PATCH …/plan/work-items/<id>/milestone/`。自动模式下的摘要行、无开始日的行写请求返回 400。

### 28.31.2 删摘要不再连带删子项

`Issue.parent` 是 CASCADE，删一行摘要会连整棵子树删掉，是数据事故。现改为：删除前先把子项提升到「最近的不会被一起删掉的祖先」，再删目标行，最后重算受影响父项的摘要日期。

- 单删（`IssueViewSet.destroy`）与批量删除（`BulkDeleteIssuesEndpoint`）两条路径都接，包在 `transaction.atomic()` 里。
- 父子同时被选中时，沿删除集向外爬：链接目标也在删除集里就继续往上，直到找到存活的祖先（缺的父项从库里补查）。

### 28.31.3 新增行自动 FS 链接上一行

甘特内新增行后，自动建一条 `FS / lag 0` 依赖：前置 = 当前可见行的最后一行，后置 = 刚建的行。这让「一路往下敲任务」自然形成串行链。链接失败只吞这一条依赖，不打断新建（用户至少拿到了一行）。

### 28.31.4 大纲缩进快捷键

- `Alt+Shift+→`：当前行缩进为上一可见行的子项。
- `Alt+Shift+←`：当前行升级为父项的父项。
- 「当前行」取甘特里悬停高亮的那一行（`activeBlockId`），不必先点选。输入框内不抢键；首行不能缩进、顶层不能升级，两种情况走 toast 说明而不是静默失败。

### 28.31.5 左栏工期可键入

左栏「工期」从只读文本改为输入框，提交语义与 MS Project 一致：**开始日不动**，按这一行自己的日历把工期顺推成完成日，再顺延后置。

- 端点：`GET/PATCH …/plan/work-items/<id>/duration/`，请求体 `{duration_days, plan_version?}`，回包 `{duration_days, batch_id, version, changes, conflicts}`。
- 只接受工作日整数天（`2ed`、`1w`、`8h` 这类写法一律不接受）；≤0 或非数字在输入框层拦掉。
- 里程碑、自动模式的摘要行、无开始日的行返回 400；摘要在自动模式下由子项汇总，不能直接改。
- 交互：Enter 提交、Esc 取消；连带挪动了其它行时 toast 告知连带行数，有冲突则列出第一条冲突原因。

### 28.31.6 验证

- 计划域单测 68 passed（新增 `TestMilestone` 4 条、MSPDI 里程碑 2 条）
- 冒烟新增 8 条断言（里程碑 4、删摘要提子 1、工期 3），`all smoke checks passed`
- `tsc --noEmit` 0 错；oxlint 0 error

---

## 28.32 关键路径标红与「连摘要 = 推整组」

本节对应 v1.52，收掉 v1.50／v1.51 里留的两个悬空决策，并修掉排查中发现的真实缺陷。

### 28.32.1 关键路径在甘特条上标红

- 浮动时间不再逐行请求：`GET …/plan/dependencies/` 的返回里多一个 `metrics`，形如
  `{"12": {"total_slack_days": 0, "critical": true}}`，一次给全项目。算法仍是 `compute_float`，
  汇总行／手动计划行／无日期行不在表里（MS Project 同口径）。
- 前端 `project-plan.store` 把这张表存成 `metrics`，提供 `isCritical()` 与 `getTotalSlack()`。
- 同一张表顺带给出 `duration_days`（工作日工期）。左栏工期输入框原来按条宽 ÷ 24 小时折算天数，
  遇到假期、补班或任务级日历时会跟真实工作日差一天，现在改用它做初值——与后端
  `working_days_between` 同一口径。
- 甘特条：关键任务整根改成危险色填充 + 深红描边，鼠标悬浮给「关键任务（浮动 N 天）」提示。
  保留条的形状与文字（状态色仍是 Plane 的既有语义，完全覆盖会让人认不出状态）。

### 28.32.2 连到汇总行 = 推整组

MS Project 里给汇总任务建关系时，它表现得像一行普通任务：排程把**整组**一起推。原实现是
「报一次冲突、纹丝不动」，用户画完线看不到任何变化。现在改为：

- 汇总行做后置时，引擎算出边界需要它推迟多少工作日，然后把这组后代**按同一工作日数平移**
  （每个子项用自己的日历折算），再让汇总日期跟着滚动。
- 手动计划的子项原地不动（人填的日期引擎不动）。
- 组内有锁了开始日（SNET）的子项时，整组推不动：不推半组，直接报
  「Task N 组内的 Task M 锁定了开始日（日期），整组无法整体后移，FS 没有落地；先解锁那一行」。
- 组内一个可排期的子项都没有时，报「没有可自动排期的子项，请先给子项排上日期」，而不是静默不动。

### 28.32.3 排查中修掉的两处缺陷

1. **改工期后撤销不回滚工期**。`PATCH …/duration/` 先自己 save 了 `target_date`，引擎读到的
   「改前值」已经是新值，于是这一行的变更不在 `result.changes` 里，撤销批次也没记它——撤销之后
   工期留着没变。现在把本行的 `(旧完成日 → 新完成日)` 作为第一条变更补进批次。
2. **连摘要平移后汇总行新日期写不回库**。`apply_reschedule` 原来在排程**之后**才快照汇总行日期，
   而整组平移已经把汇总推过了，快照与最终值相同 → 判定「没变」→ 不写库。改为排程**之前**快照。

### 28.32.4 验证

- 计划域单测 73 passed（新增 `TestSummaryLinkPush` 5 条：整组平移、不再报冲突、手动子项不动、
  空组报原因、锁定子项报原因）
- 冒烟新增 3 条断言（依赖回包带 `metrics`、FS 连摘要推整组、改工期后撤销还原完成日），
  `all smoke checks passed`
- `tsc --noEmit` 0 错；oxlint 0 error；ruff 无问题；`manage.py check` 无问题

---

## 29. 基线 / 版本 / 变更记录 / 体检 / 导入 的产品方案（v1.53 草案）

这一节先定口径再动手，避免三个"时间维度"混成一个。

### 29.1 三个时间维度各管什么

| 概念 | 回答的问题 | 数据性质 | 数量 |
| --- | --- | --- | --- |
| 版本（Version） | 这一版**要交付什么**、什么时候发 | 范围归属 + 目标发布日 | 多个，串成发布序列 |
| 基线（Baseline） | 我们**当初打算**什么时候做、做几天 | 某一时刻的日期快照（只读） | 0..N 个，可命名「首发基线」「改版基线」 |
| 实际（Actual） | **现在**排的是什么 | 工作项上的 start_date / target_date | 一份，随时变 |

一句话：**版本管范围，基线管承诺，实际管现状**。三者不能互相替代——这就是为什么"版本对比"回答不了"我拖了多少天"，而"基线对比"也回答不了"这一版少交付了什么"。

再补一句最容易混的：**版本不是基线的"另一种"，二者是一对多且方向相反**。一个版本可以有很多条基线（发布前打一条、评审再打一条）；一条基线只能属于一个版本（或不属于任何版本，作为项目级基线）。所以"切换版本"切的是范围视角，"切换基线"切的是拿哪一版承诺来比——两件事。

### 29.1.1 纠正：客户计划与内部计划不是"同一批任务的两套标签"

原稿把客户版/内部版当成同一实体的三套编号，这是错的。真实情况是：

- **客户计划的行**是客户看得懂的交付项，名称是客户口径（"样机 AOI 检测验收"），粒度粗，日期是**对外承诺**；
- **内部计划的行**是研发执行任务，名称是内部口径（"AOI 算法调参 v2"），粒度细，日期是**内部排期**；
- 两者**不是同一批行**：行数不同、名称不同、日期来源不同（一个来自承诺，一个来自排期）。

用标签/组合视图硬塞在一张计划里，结果一定是：甘特上客户行和内部行混排、编号跳号、WBS 断裂、筛选后只剩一半看起来像坏了。这条路不走。

### 29.1.2 正确模型：一个项目多份计划（Plan 作为一等实体）

`ProjectPlan`：一份计划 = 一套独立的 WBS、编号、依赖、日期、日历、关键路径。

| 计划 | 内容 | 日期来源 | 谁维护 |
| --- | --- | --- | --- |
| 内部计划（默认） | 研发执行任务，细 | 排期派生 | PM/研发 |
| 客户计划 | 对外交付项，粗 | 合同/承诺 | PM |
| GPM 计划（可选） | 集团模板要求的阶段口径 | 上报口径 | PM |

**隔离规则（关键，不隔离就会互相打架）**：

1. 工作项挂在唯一一份计划上（`Issue.plan_id`，迁移时全部落到项目的默认内部计划）。
2. 依赖只在同一份计划内合法；跨计划建依赖一律拒绝——两套日期互推会变成死循环。
3. WBS 编号、汇总行、浮动时间、关键路径、项目完工日，全部**按计划独立算**。
4. 甘特/看板/列表默认只看一份计划，顶部一个计划切换器；「我的工作」默认只统计内部计划。

**对照表（`PlanDeliveryLink`）：内部任务 ↔ 客户交付项，多对多。**

- 已定：客户计划**完全另起**，不从内部计划挑行生成，所以对照表不参与建行，只做事后挂接，**手工维护、可空**。
- 已定：**不做自动顺延**。客户日期是承诺，且通常比内部宽松（客户 6/30、内部 5/20），内部延后只提示不修改客户行。
- 它的用途只有一个但很值：**风险传导**——内部任务延后 → 客户交付项旁出现提示"支撑它的内部 X 已延后 N 天"，谁来催都能立刻说清。不挂接也能正常用，只是没有这条提示。

**版本与计划的关系**：版本属于某一份计划（客户版本属于客户计划，内部版本属于内部计划）。跨计划的版本对应靠一张轻量映射（客户 V1.2 ↔ 内部 R3），只用于报表和对外沟通，不做自动日期同步。**GPM 是独立的第三份计划**（集团有自己的阶段口径），不是客户计划的别名。

### 29.1.3 版本不是一个工作项（但有一个发布里程碑）

会问"每个版本是不是都对应一个工作项"，答案：**版本本身不进计划，发布这个动作进计划**。

- 版本是元数据：范围容器 + 发布日 + 状态。它出现在版本列表、版本详情、看板分组里，不占甘特一行。
- 如果把版本做成工作项，会立刻出问题：任务归属版本（A 属于 V1.2）而版本自己又是一个任务（V1.2 属于谁？），归属递归、甘特多出一堆没有工期的行、所有"工作项数量/完成率"统计被版本行污染。
- 正确做法：每个版本在所属计划里生成**一个发布里程碑**（零工期，菱形），名称 `发布 V1.2`，日期 = 发布日。`ProjectVersion.release_milestone_issue` 指过去，可空。
  - 新建版本时默认勾选"在计划中创建发布里程碑"；
  - 改发布日 = 改这一行的日期；删版本时提示"是否一并删除发布里程碑"；
  - 里程碑不参与工期与浮动统计（本来就不参与），所以不会污染关键路径，只会成为关键路径的终点候选——这正是我们想要的。

### 29.2 数据模型

- `ProjectPlan`：`project / kind(internal｜customer｜gpm) / name / is_default / owner`。项目创建时自动建一份 `internal` 默认计划。
- `Issue.plan_id`：非空，指向所属计划；迁移时统一填默认计划。
- `PlanDeliveryLink`：`internal_issue / customer_issue`，`(internal_issue, customer_issue)` 唯一，同项目内约束。
- `ProjectVersion`：`plan / name / target_release_date / status(计划中｜已发布) / description / release_milestone_issue(可空, 指向该计划里的发布里程碑)`。工作项通过现有关系归属版本（一个任务最多属一个版本，避免范围口径分裂）。
- `ProjectVersionAlias`：`version / scheme(customer｜internal｜gpm) / code`，`(version, scheme)` 唯一——用于**同一份计划内**的对外编号，不承担跨计划合并。
- `ProjectBaseline`：`plan / name / captured_at / version(FK, 可空) / created_by`。
- `ProjectBaselineItem`：`baseline / issue / start_date / finish_date / duration_days / is_milestone`。
  - 用子表而不是一坨 JSON：对比要按行查、按项目筛、按版本过滤，JSON 到后面一定被逼着重写。
  - 汇总行**不入基线**：基线里的父项日期由子项 min/max 现算，否则"基线里的汇总"和"现在的汇总规则"会互相打架。
  - 手动计划行照存：人填的日期也有"当初"。
  - 基线一经创建即只读，想改就"再存一个"（MS Project 同思路，最多 11 个，这里不设上限但建议 5 个内）。

### 29.3 基线怎么体现

基线按**计划**打：内部计划一条、客户计划一条，各自算偏差，不混算（客户计划的行少、粒粗，混进内部行会把完工偏差算歪）。

1. **甘特条后的灰影**：该行有基线且与当前不同时，在条后面画一条 30% 透明度的灰条，长度/位置 = 基线区间。项目级开关（默认开）。
2. **左栏两列**：「开始偏差」「完成偏差」，单位工作日，正数=延后（红）、负数=提前（绿）、无基线=「—」。走现有列系统，默认可关。
3. **项目头部一个数**：`完工偏差 = 当前项目完工日 − 基线完工日`（工作日）。这是最小可用的"项目健康度"读数。
4. **版本详情页**：该版本下所有任务的偏差分布（按时延天数分桶），以及"超出发布日的任务数"。

### 29.4 基线 × 版本 怎么对照

基线记 `version` 归属，于是三种对比各有明确入口：

- **自动打基线**：版本状态改成「已发布」时自动打一条只读基线，命名「vX 发布基线」。这样"版本 vs 其基线"永远有对照物，不用靠人记得去打。
- **基线 vs 实际**（项目内，最常用）：每行偏差 + 项目完工偏差。回答"拖了多少天"。
- **版本 vs 版本**（版本页）：两版的工作项集合差（新增／移出／留任）+ 目标发布日差 + 各版范围大小。回答"这一版比上一版多了什么"。
- **版本 vs 其基线**（版本详情）：范围未变但日期漂了 → 风险；范围变了但日期没动 → 承诺虚高。这一屏就是"承诺 vs 现实"的两栏对照。

注意：**版本对比不做逐任务日期对比**。同一个任务在两个版本里日期本来就会不一样（重排过），逐任务比只会得到噪音；版本层只比"范围"和"发布日"两件事。

### 29.5 计划变更记录放哪

放**项目内计划视图的右侧抽屉**，不新建一级页面：

- 入口：甘特工具栏「变更记录」按钮。
- 内容：时间倒序的批次列表（谁 / 何时 / 操作类型 / 影响几行 / 前后日期摘要），点条目展开明细并可「撤销这一批」——撤销数据 (`PlanChangeBatch`) 已经存在，缺的只是一个读接口 + 抽屉。
- 不放工作区级：计划变更天然属于某个项目，跨项目混在一起没人看。

### 29.6 计划体检放哪

**项目级**，两处入口、同一份结果：

1. 甘特工具栏「体检」→ 抽屉出问题清单：依赖成环、有前置无日期、里程碑落在非工作日、汇总与子项不一致、超出所属版本发布日、有依赖但被手动计划挡住。
2. 项目概览页一张「计划健康」卡片，只显示问题计数，点进去是同一个抽屉。

不放进「我的工作」：那是任务视角，体检是计划质量，混进去会让人以为"我的任务有问题"。

### 29.7 导入（XML / Excel / MPP）

- **MS Project XML**：优先做。与我们导出的结构对称，能无损往返（任务、层级、依赖、日历、里程碑、手动/自动）。
- **Excel**：固定模板（WBS 编号 / 名称 / 开始 / 完成 / 工期 / 前置 / 里程碑 / 责任人 / 版本）。导入时按 WBS 建层级、按前置文本建依赖。
- **MPP**：不自己解析二进制。两条路：提示用户在 Project 里「另存为 XML」；或本机调用 MPXJ CLI 转换（Windows 单机部署可行，但要多一个 Java 依赖，先不做）。
- 入口：项目「…」菜单 → 导入计划；导入前先预演（列出将新建/更新多少行、有无冲突），确认后再写库。

### 29.8 AI 入口改成 MCP（已实现）

不做站内聊天。AI 入口位置改成「MCP 服务」页：

- 生成/吊销访问 token；
- 展示本地 endpoint（stdio 与 http 两种）与可用工具清单；
- 工具集先定：`list_projects`、`list_work_items`、`create_work_item`、`update_work_item`、`set_dates`、`create_dependency`、`import_plan`、`run_health_check`。
- 写操作一律走现有 plan 接口（带 plan_version 乐观锁），保证外部 AI 改计划和人在界面上改计划走同一条路，不会绕过排程引擎。

**落地细节**

- **端点**：`POST /mcp/`（挂在 `/api/` 之外，不走会话中间件），JSON-RPC 2.0 的最小面：`initialize` / `ping` / `tools/list` / `tools/call`。服务端不主动推消息，因此不提供 SSE 流——用 HTTP 传输的客户端按普通请求-响应即可。
- **令牌**：`McpAccessToken`（迁移 `0140`）字段 `name / user / prefix / token_hash / last_used_at / revoked_at`。库里只存 sha256，明文**只在建令牌那一次**返回；界面显示成 `mc_ab12…` 前缀 + 最近使用时间，吊销后保留记录。
  - 踩过的坑：令牌不能用 `created_by` 记录签发人——`BaseModel.save()` 会用 crum 的当前用户覆盖它，在无中间件场景（脚本、测试）会变成 `None`，于是所有 `_call_api` 都 401。改用显式 `user` 外键，语义也更准：令牌以签发人身份行动，命中同一套项目权限。
- **工具实现分两类**（有意为之）：
  - 读（`list_projects` / `list_plans` / `list_work_items`）直接走 ORM，少一层序列化，`limit` 上限 1000；
  - 写（建/改行、改日期、建依赖、导入、体检）全部转成一次**内部 API 调用**：`APIRequestFactory` + `force_authenticate(token.user)` + `resolve(path)` 直调视图。于是并发令牌、排期引擎、撤销批次、体检口径与界面完全一致。`set_dates` 与界面拖动同序：先 PATCH 日期，再 `POST /plan/recalculate/`。
  - 跨计划建依赖在工具层先拦一次（两行 `plan_id` 不同直接报错），视图层还有第二道。
- **前端**：`设置 → MCP 服务`（新建/吊销令牌、复制接入地址与令牌、9 个工具说明、`Authorization: Bearer` 与客户端 JSON 示例）；原「AI 聊天」占位页改为 MCP 接入指引（地址 + 配置片段 + 工具列表），侧栏该项与文案统一改成「MCP 服务」。
- **验证**：冒烟脚本新增 6 条（initialize、9 个工具、create_work_item 落在默认计划、set_dates 写入并重排、create_dependency 走引擎、health 报告、坏令牌 401）全绿；`tsc` 0 错、`sync:check` 22 语言 100%。

### 29.9 落地顺序

0. **计划分层先行**：`ProjectPlan` + `Issue.plan_id` + 计划切换器 + 依赖/汇总/编号按计划隔离。这一步不做，后面所有对比都建在错的假设上（客户行和内部行混一张表）。首次迁移为每个项目生成 `internal` 默认计划，并把已有工作项全部归入它，界面行为不变。
1. 基线（模型 + 甘特灰影 + 偏差两列 + 项目完工偏差），按计划独立。
2. 版本（挂计划下 + 别名表 + 发布时自动打基线 + 发布里程碑行）。
3. 交付对照表 `PlanDeliveryLink`（**手工挂接、可空、可选**）+ 风险提示；不阻塞前面的步骤，放到版本之后做。
4. 变更记录抽屉（读接口已有数据，工作量小）。
5. 计划体检抽屉 + 概览卡片。
6. 导入：XML → Excel →（MPP 只做引导）。
7. MCP 服务页。

### 29.10 落地记录：计划分层（已实现）

**数据**

- `ProjectPlan`（表 `project_plans`）：`project / name / kind(internal｜client｜gpm｜custom) / description / is_default / sort_order`，`(project, is_default=True)` 唯一约束 `uniq_default_plan_per_project`，同 `kind` 只允许一份（`custom` 除外，上限 8 份）。
- `Issue.plan` FK（`SET_NULL`）：`Issue.save()` 里 `_ensure_default_plan()` 兜底，任何入口新建的行都不会出现"无计划"。
- 迁移 `0139_project_plans`：建表 + 加列 + 索引 + 约束 + 回填（每项目一份「内部计划」，历史行全部归入；本地库 13 个项目 → 13 份计划、0 行 `plan_id is null`）。

**服务端隔离面**

`plan_service` 里 `load_plan / dependency_map / constraint_map / task_mode_map / milestone_map / outline_map / project_float_map / apply_reschedule / would_create_cycle` 全部加 `plan_id` 参数；依赖边按 `source_issue__plan_id` 与 `target_issue__plan_id` 双向过滤，所以一份计划看不到另一份的连线；`save_expression` 的前置候选只从同计划里选。视图统一入口 `_plan_id_from(request)`（GET 读 query、写请求读 body），非法/缺省落项目默认计划（`resolve_plan`）。

**刻意保留的项目级口径**

`plan_version` 与变更批次（`plan/batches/`）仍按项目计。理由：并发令牌的语义是"有人改动了这张表"，而切换计划不会让旧令牌失效；把版本号拆到计划级会让撤销抽屉与体检报告都要带上计划维度，收益不抵复杂度。这一条是简化，不是遗漏。

**前端**

- `ProjectPlanStore`：`plansByProject / activePlanByProject / plansLoadedByProject` + `fetchPlans`（在途去重）、`getActivePlanId`（记住上次选择，回落默认计划）、`setActivePlan`（清派生数据 → 重拉依赖/浮动 → `bumpVersion` 触发行重取）、`createPlan / renamePlan / deletePlan`。
- 甘特顶部「计划切换器」（`plan-switcher.tsx`）：分段按钮列全部计划，`＋` 菜单按类型新建（内部/客户/GPM 已有则置灰，只能加自定义），`⋯` 改名或删除（默认计划禁删）。切换即换整张表。
- 行集合：`base-gantt-root` 的 `fetchIssues` 带 `planId`，并**等计划列表到位再取行**（否则先拉全项目再拉本计划，整张甘特闪两下）；快速新建带的 `plan_id` 是当前计划，新行不会跑到内部计划去。
- 导出/体检都带当前计划；`GET issues?plan=<uuid>`（`filter_plan`）让列表/看板同一口径。

**验证**：计划域单测 84 passed；冒烟脚本新增 11 条（默认计划唯一、`issue_count` 只算未归档未删除、重复内部计划 400、客户计划行不进内部计划、`?plan=` 过滤、跨计划依赖 400、改名、默认计划禁删、删计划连行一起删）全绿。
