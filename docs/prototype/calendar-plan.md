# 项目日历与 MS Project 排期方案（决策汇总 v1）

> **状态**：方案定稿，**代码尚未落地**。本文只描述要做什么、做在哪、怎么验收，不代表已实现。
> **可交互原型**：`docs/prototype/calendar-ui.html`（v3，已用 Playwright 验证 popover 可见、`errors: none`）
> **核查基线**：本地 `D:\plane`，Plane v1.5.1 single-user fork。文中所有文件路径、组件名、行号均按当前代码实测，不是按文档自述。
> **强约束**：一定要复用现有组件，不要新建自定义 UI 控件。

---

## 0. 一页结论

| 问题 | 最终结论 |
| --- | --- |
| 日历是全局还是项目级？ | **项目级**。一个项目可以有多份日历（如「中国·标准」「泰国·标准」）。 |
| 日历入口放哪？ | 项目左侧导航，与 **周期 / 模块 / 视图 / 页面** 同一阶，独立路由 `.../calendars`。 |
| 要不要模板库？ | **不要**独立模板库。新建日历时「复制自本项目已有日历」即可，避免多一层抽象。 |
| 日历存什么？ | 只存**哪几天是工作日**（周一~周日 7 个布尔）+ 例外日期（放假 / 补班）。**不存小时、不存时间段、不做 24 小时日历**，一律按「一天」计。 |
| 工作项要不要改？ | 要。`Issue.calendar` 可空外键，**空 = 用项目默认日历**。 |
| 单工作项在哪改？ | 工作项详情的 **「属性 → 详情」分组**里加一行「日历」，不是侧栏另开面板、不是甘特图设置。 |
| 甘特图怎么显示休假？ | **没有日历选择器**。每一行按该工作项自己的日历画非工作日底纹，任务条保持连续不切段。 |
| MS Project 怎么兼容？ | 不写 `.mpp` 二进制，生成 **MSPDI XML**（MS Project 可直接打开）。 |
| 前后置关系？ | 复用现有 `IssueRelation`；FS / SS / FF 已有近似类型，SF 需新增；`lag` 需新增字段，单位按**天**。 |

---

## 1. 目标与边界

**做**

1. 项目内维护多份日历（工作周 + 例外日期 + 公共假日导入）。
2. 工作项可单独指定日历，甘特图据此渲染。
3. 导出可被 MS Project 打开的排期文件，带日历与前四种前后置关系。

**不做**

- 不做工作空间级统一日历、不做跨项目模板库、不做日历模板市场。
- 不做小时级容量、班次、工时时段、24 小时日历。
- 不做自动排程引擎（不自动改 `start_date` / `target_date`）；日历只影响「显示」和「导出」。
- 不做甘特图上的全局底纹日历切换器。
- 不写 `.mpp`。

---

## 2. 最终设计决策 vs 被推翻的做法

| 决策点 | 最终结论 | 曾经被推翻的做法 |
| --- | --- | --- |
| 归属层级 | 项目级，多日历 | 工作空间级 `HolidayLibrary` / `CalendarTemplate` 模板库 |
| UI 形态 | 项目导航里的独立页面 | MS Project 风格「更改工作时间」模态对话框 |
| 时间粒度 | 只定义哪几天上班，默认一天 | 工作时间段（09:00–18:00）、小时容量、24 小时日历 |
| 工作项入口 | 详情页「属性 / 详情」分组 | 侧栏独立属性面板 / 甘特图上的日历选择器 |
| 甘特底纹 | 每行按自己的日历画，任务条连续 | 全局底纹日历切换器、按选中日历切段任务条 |
| 左栏 | 细列表，日历常显可选 | Tab 切换（会把列表藏起来）、整块重卡片 |
| 单日操作 | 点日期弹 Popover | 页面底部悬浮的单日设置区 |

---

## 3. 日历模型

### 3.1 两张新表

```python
# 计划落点：apps/api/plane/db/models/scheduling.py（当前不存在，Glob 已确认）
class ProjectCalendar(BaseModel):
    project = models.ForeignKey(
        "db.Project", related_name="calendars", on_delete=models.CASCADE
    )
    name = models.CharField(max_length=64)
    timezone = models.CharField(max_length=64, default="Asia/Shanghai")
    working_days = models.JSONField(default=list)   # [1,2,3,4,5] = 周一~周五
    is_default = models.BooleanField(default=False) # 每项目唯一一份默认日历


class ProjectCalendarException(BaseModel):
    calendar = models.ForeignKey(
        ProjectCalendar, related_name="exceptions", on_delete=models.CASCADE
    )
    date = models.DateField()
    name = models.CharField(max_length=64)          # 例：春节、宋干节、补班
    working = models.BooleanField(default=False)    # False=放假，True=补班
    source = models.CharField(max_length=32, default="custom")  # custom | public_holiday

    class Meta:
        unique_together = ["calendar", "date"]
```

### 3.2 工作项改动

```python
# apps/api/plane/db/models/issue.py — Issue 新增一个可空外键
calendar = models.ForeignKey(
    ProjectCalendar, null=True, blank=True,
    on_delete=models.SET_NULL, related_name="issues",
)
```

`NULL` 语义固定为「跟随项目默认日历」，这样**存量工作项零迁移成本**，不需要回填。

### 3.3 判定规则（伪代码）

```text
is_workday(date, calendar):
    1. 先查 calendar.exceptions[date]         -> 命中则用 exception.working（例外优先）
    2. 否则 date.isoweekday() in working_days -> 是工作日
```

### 3.4 特性开关

`Project` 模型 + serializer + `@plane/types` 新增 `calendar_view: boolean`，与 `cycle_view / module_view / page_view` 同级，用于导航项 `shouldRender`。**当前代码里没有这个字段**，是新增项。

---

## 4. 代码落点（实测）

| 层 | 文件 | 现状（实测） | 改动 |
| --- | --- | --- | --- |
| 模型 | `apps/api/plane/db/models/scheduling.py` | 不存在 | 新建两张表 |
| 模型注册 | `apps/api/plane/db/models/__init__.py` | 已有 | 追加 import |
| 工作项 | `apps/api/plane/db/models/issue.py:299` | `IssueRelation` 在此；`Issue` 无 `calendar` | 加 FK |
| 序列化 | `apps/api/plane/app/serializers/scheduling.py` | 不存在 | 新建 |
| 视图 | `apps/api/plane/app/views/scheduling/calendar.py` | 不存在 | 新建 CRUD + 例外批量写 |
| 路由 | `apps/api/plane/app/urls/scheduling.py` | 不存在 | 新建 |
| 路由注册 | `apps/api/plane/app/urls/__init__.py:5-46` | `from .xxx import urlpatterns as xxx_urls` 再展开 | 追加一行 import + 展开 |
| 导出 | `apps/api/plane/app/urls/exporter.py:10-16` | 仅 `export-issues` 一个端点 | 追加 MSPDI 导出端点 |
| 前端服务 | `apps/web/services/scheduling.service.ts` | 不存在 | 新建 |
| 项目路由 | `apps/web/app/(all)/[workspaceSlug]/(projects)/projects/(detail)/[projectId]/` | 实测目录：`archives cycles issues layout.tsx modules pages views` | 新增 `calendars/page.tsx` |
| 路由表 | `apps/web/app/routes/core.ts` | 已有 | 追加 calendars 路由 |
| 导航 | `apps/web/components/workspace/sidebar/project-navigation.tsx:72-126` | `baseNavigation` 已有 5 项 | 追加 calendars |
| 工作项属性 | `apps/web/components/issues/issue-detail/sidebar-sections.tsx:104-145` | 标题「属性」+ `Details` 分组 | 分组内加「日历」行 |
| 甘特 | `apps/web/components/gantt-chart/blocks/block-row.tsx` | 行级组件，能拿到 `block.data` | 行内叠非工作日底纹层 |
| 甘特时间轴 | `apps/web/components/gantt-chart/chart/views/month.tsx:33-80` | 只渲染表头 / 周列，全局层 | **不改**（底纹不能画在全局层） |

### ⚠️ 一处必须修正的旧结论

之前方案里写「导航 `sortOrder: 5`」是**错的**。实测 `project-navigation.tsx`：

| sortOrder | key |
| --- | --- |
| 1 | `work_items` |
| 2 | `cycles` |
| 3 | `modules` |
| 4 | `views` |
| 5 | `pages` |

所以 `calendars` 应为 **`sortOrder: 6`**（排在页面之后）。导航项形态：

```ts
{
  i18n_key: "sidebar.calendars",
  key: "calendars",
  name: "Calendars",
  href: `/${workspaceSlug}/projects/${projectId}/calendars`,
  icon: CalendarsOutline,
  access: [EUserPermissions.ADMIN, EUserPermissions.MEMBER],
  shouldRender: project?.calendar_view ?? false,
  sortOrder: 6,
}
```

---

## 5. 项目内「日历」页面 UI

### 5.1 骨架（v3 原型已实现）

```text
┌──────────┬─────────────────────────────────────────────────────────┐
│ 左侧细栏  │  中国·标准   Shanghai · 5天工作制        [导入公共假日 ▾] [⋯] │
│ (常显)   ├─────────────────────────────────────────────────────────┤
│          │  工作时间   [一][二][三][四][五][六][日]  «双休制»          │
│ ▸中国·标准│             └─ Segmented Control（连体按钮）               │
│  泰国·标准├──────────────────────────┬──────────────────────────────┤
│ + 新建    │  月历网格                  │  例外日期表                   │
│          │  ‹  2027年4月  ›  今天     │  名称 / 日期 / 类型 / 来源     │
│          │  · Today 高亮              │  + 添加                      │
│          │  · 非工作日极浅灰           │                              │
│          │  · 放假淡黄 / 补班淡蓝      │  月度统计                     │
│          │  · 点日期 → Popover        │  ● 非工作 ● 放假 ● 补班       │
└──────────┴──────────────────────────┴──────────────────────────────┘
```

左栏**不用 Tab**（用户要求「日历一直显示，需要可以选择」，Tab 会隐藏列表）。例外表不做抽屉/浮层，避免遮住月历。

### 5.2 数据怎么点选

| 操作 | 交互 | 复用组件 |
| --- | --- | --- |
| 选中日历 | 左栏**单击列表项**，选中项加粗 + 左侧高亮条 | `@makeplane/propel/components/list` 的 `ListItem` |
| 新建日历 | 顶部「+ 新建」→ Dialog：名称 / 时区 / 复制自（本项目已有日历） | `propel/dialog` + `propel/select` + `propel/input` |
| 重命名 / 删除 | 收进右上角 `⋯` 下拉，删除项标红 | `propel/menu` + `propel/icon-button` |
| 改工作周 | 7 天连体 **Segmented Control**，点选切换；旁边「双休制」小 Tag | `propel/button-group` + `propel/badge` |
| 导入公共假日 | 下拉选国家 / 年份 → 批量写入 exceptions，`source = public_holiday` | `propel/select` |
| 单日例外 | **单击月历日期 → Popover**：设为工作日 / 设为非工作日 / 删除例外 | `propel/popover` |
| 多日批量 | 连点 / 框选多个日期 → 出现快捷操作条，一次标记 | `propel/popover` + `propel/button`（原型里只有提示文案，**未落地**） |
| 例外表定位 | 点表格行 → 月历跳到该月并选中该日 | `propel/table` |
| 例外表行操作 | 行内 `⋯`：编辑 / 删除 | `propel/menu` |
| 例外日期录入 | 名称 + 日期 + 类型 | `packages/blocks/src/property-select/date-select.tsx`（或 `date-range-select.tsx` 做区间） |

### 5.3 例外日期的三种来源与优先级

1. **工作周**（`working_days`）—— 基础规则。
2. **公共假日导入**（`source=public_holiday`，`working=False`）—— 中国 / 泰国分别导入，不合并成一套。
3. **自定义例外**（`source=custom`，`working=True` 为补班）—— 覆盖前两者。

同一日期只保留一条例外（`unique_together`），后写覆盖先写。

### 5.4 v3 设计令牌

```css
--bg-app:#F7F8FA;  --card:#FFFFFF;  --line:#EAECF0;
--brand:#2F6FEB;   --brand-soft:#EDF3FF;  --brand-line:#C7D7FE;
--nowork:#F7F8FA;  --hol:#FFF8E6;  --hol-t:#B54708;
--makeup:#EEF3FF;  --makeup-t:#1F4FD8;
```

间距统一 8 / 16 / 24px 网格；页面浅灰底 + 白色卡片浮起。

---

## 6. 组件复用清单（实测 `@makeplane/propel@0.9.7`）

包实际位于 `node_modules/.pnpm/@makeplane+propel@0.9.7_.../dist/components/`，以下目录均存在：
`badge, button, button-group, calendar, dialog, drawer, icon-button, list, menu, popover, select, table, tabs, toolbar, tooltip, ...`

| 用途 | 组件 | 来源 |
| --- | --- | --- |
| 左栏日历列表 | `ListItem` / `ListItemLabel` | `propel/components/list`（`project-navigation.tsx:17` 已在用） |
| 工作时间连体按钮 | `ButtonGroup` | `propel/components/button-group` |
| 双休制 / 类型 / 来源标签 | `Badge` | `propel/components/badge` |
| 单日操作气泡 | `Popover` | `propel/components/popover` |
| 国家 / 年份 / 工作项日历选择 | `Select` | `propel/components/select` |
| `⋯` 更多菜单 | `Menu` / `MenuItem` | `propel/components/menu` |
| 月份导航图标 | `IconButton` | `propel/components/icon-button` |
| 例外日期表（浅灰表头） | `Table` | `propel/components/table` |
| 新建日历表单 | `Dialog` + `DialogContent` | `propel/components/dialog`（`components/cycles/modal.tsx` 已有用法） |
| 日期录入 | `DateSelect` / `DateRangeSelect` | `packages/blocks/src/property-select/` |
| 属性行容器 | `SidebarPropertyListItem` | `apps/web/components/common/layout/sidebar/property-list-item.tsx:19` |
| 属性分组容器 | `IssueDetailSidebarGroup` | `apps/web/components/issues/issue-detail/sidebar-group.tsx` |
| 甘特组件复用先例 | `modules/gantt-chart/modules-list-layout.tsx` | 现有代码（周期 / 模块甘特已复用 `components/gantt-chart/*`） |

### 两个必须如实说明的例外

1. **月历网格无法 100% 复用 `propel/calendar`。**
   实测 `dist/components/calendar/calendar.d.ts` 注释原文：
   > *"Forwards react-day-picker's DayPickerProps (mode, selected, onSelect, disabled, month, defaultMonth, etc.). **Styling props are omitted because propel owns the look.**"*

   即 `modifiers` / `modifiersClassNames` 这类自定义配色能力被刻意省略，无法给「放假 / 补班 / 非工作日 / Today」上色。因此月历网格在**页面内按现有 design tokens 自绘**（原型 v3 已这么做）。这属于页面渲染代码，**不是新建组件库组件**，也不能对外声称「完整复用」。

2. **工作项日历选择需要新增一个业务装配文件** `packages/blocks/src/property-select/calendar-select.tsx`。
   它不实现任何自定义控件：只是把 `propel/Select` + 现有 `module-select.tsx` 的取值/写入模式套到 calendar 数据源上，等于「接一个新数据源」。控件本身 100% 复用。若要求零新增文件，也可直接在 `sidebar-sections.tsx` 内联 `Select`，代价是详情页 / peek overview / modal 三处各写一遍，不建议。

---

## 7. 工作项详情改造

### 7.1 真实落点

用户指的那个「属性 / 详情」分组，代码上是 `apps/web/components/issues/issue-detail/sidebar-sections.tsx`：

- `:104` 标题 `t("common.properties")`（属性）
- `:113` `IssueDetailSidebarGroup label={t("common.details")}`（详情）
- `:114-144` 现有的 Parent / Labels / Estimate 三行，每行用 `SidebarPropertyListItem`

同一组件被两处复用：`issue-detail/sidebar.tsx`（详情页右栏）与 `peek-overview/properties.tsx`（peek 概览底部，`main-content.tsx:236` 在窄屏也挂载）。**在这一个组件里加一行，详情页与 peek 概览同时生效**，不用改两遍。

### 7.2 新增行

```tsx
// 放在 Details 分组内，Estimate 之后
<SidebarPropertyListItem icon={CalendarOutline} label={t("common.calendar")}>
  <CalendarSelect
    value={issue.calendar_id ?? null}   // null 显示为「项目默认（中国·标准）」
    onChange={(id) =>
      issueOperations.update(workspaceSlug, projectId, issueId, { calendar_id: id })
    }
    projectId={projectId}
    disabled={disabled}
  />
</SidebarPropertyListItem>
```

下拉里第一项固定是「项目默认」，其余列出本项目所有日历（含时区小字）。不显示任何时间字段。

---

## 8. 甘特图显示逻辑

**核心判断：底纹必须画在「行」层，不能画在「时间轴」层。**

理由（代码实据）：`chart/views/month.tsx:33-80` 渲染的是整个图表共享的表头与周列，那里拿不到单个任务的日历；而 `blocks/block-row.tsx:31-40` 每行能拿到 `block` / `block.data`，也只有这里知道该行属于哪个工作项。

| 项 | 结论 |
| --- | --- |
| 日历选择器 | **没有**。甘特图直接跟踪每个工作项自己的日历 |
| 底纹 | 每个任务行叠一层绝对定位的非工作日格子，宽度用 `currentViewData.data.dayWidth` 算（原型用 SVG `<rect>`，实现时用 div 层即可） |
| 任务条 | **保持连续**，不因休假切段、不自动延长工期 |
| 不同日历混排 | 同一时程里中国 / 泰国任务行紧挨着，各自底纹不同，一眼可辨 |
| 视觉 | 非工作日极浅灰 `var(--nowork)`；放假淡黄；补班淡蓝；图例用色块 |
| 性能 | 只渲染可视区间内的日期格子，行数多时按 `IntersectionObserver`（`block-row.tsx:53-70` 已有该机制）跳过离屏行 |

原型中的示意实现：

```js
TASKS.forEach((t, i) => {
  const y0 = HEAD + i * ROW;
  for (let k = 0; k < DAYS; k++) {
    if (!isWork(addD(D0, k), t.cal))
      shade += `<rect x="${k*DW}" y="${y0}" width="${DW}" height="${ROW}" fill="var(--nowork)"/>`;
  }
});
```

---

## 9. MS Project / MSPDI 导出

**结论：不写 `.mpp` 二进制**（私有格式、无稳定公开规范），改为生成 **MSPDI XML**，MS Project 原生「打开 → XML 格式」即可读入，也能被 ProjectLibre / 多数排程工具识别。

在 `apps/api/plane/app/urls/exporter.py` 追加一个端点（现有仅 `export-issues`，`:10-16`），输出三段：

| MSPDI 段 | 数据来源 |
| --- | --- |
| `<Calendars><Calendar><WeekDays><WeekDay><WorkingTimes>` | `ProjectCalendar.working_days` → 工作日写默认 08:00–12:00 / 13:00–17:00（**导出时的形式化占位，UI 不暴露、DB 不存**） |
| `<Exceptions><Exception><TimePeriod>` | `ProjectCalendarException`（放假 = 非工作，补班 = 工作） |
| `<Tasks><Task><CalendarUID>` + `<PredecessorLink>` | `Issue.calendar` / `Issue.start_date` / `target_date` / `IssueRelation` |

> 这里有个必须说清的取舍：MSPDI 规范要求日历给出 WorkingTimes，而本地模型明确不存小时。所以导出时**统一填一个 8 小时占位**，只用来满足格式合法性，不参与本地任何计算，也不回写数据库。这是格式适配，不是偷偷把「小时日历」加回来。

---

## 10. 前后置关系 FS / SS / FF / SF

### 10.1 现有实现（实测 `apps/api/plane/db/models/issue.py:275-296`）

```python
class IssueRelationChoices(models.TextChoices):
    DUPLICATE      = "duplicate",      "Duplicate"
    RELATES_TO     = "relates_to",     "Relates To"
    BLOCKED_BY     = "blocked_by",     "Blocked By"
    START_BEFORE   = "start_before",   "Start Before"
    FINISH_BEFORE  = "finish_before",  "Finish Before"
    IMPLEMENTED_BY = "implemented_by", "Implemented By"

IssueRelationChoices._RELATION_PAIRS = (
    ("blocked_by", "blocking"), ("relates_to", "relates_to"),
    ("duplicate", "duplicate"), ("start_before", "start_after"),
    ("finish_before", "finish_after"), ("implemented_by", "implements"),
)
```

`IssueRelation.relation_type` 是 `CharField(max_length=20)`，**没有 `choices=` 约束**（`:302-306`），所以新增 SF 不需要改字段类型，只要扩展 `IssueRelationChoices` 与 `_RELATION_PAIRS`。
`api/views/issue.py:2505-2650` 的关系汇总端点也要同步补上新类型。

### 10.2 映射表

| MS Project | Type | Plane 现有 / 新增 | 语义 |
| --- | --- | --- | --- |
| FS 完成→开始 | `2` | `blocked_by` / `blocking`（已有） | 最接近，可直接映射 |
| SS 开始→开始 | `4` | `start_before` / `start_after`（已有） | ⚠️ **语义近似**，见下 |
| FF 完成→完成 | `1` | `finish_before` / `finish_after`（已有） | ⚠️ **语义近似**，见下 |
| SF 开始→完成 | `3` | **新增** `start_to_finish` / `finish_to_start` | 需扩 choices + pairs |

> ⚠️ **诚实标注**：Plane 的 `start_before` / `finish_before` 是「A 早于 B」的**顺序/依赖**语义，不是 MS Project 的「起点对齐 + lag」或「终点对齐 + lag」。直接映射能让 MS Project 打开不报错、依赖方向不丢，但**不保证工期计算结果一致**。要做到严格等价，必须引入 lag 并明确约束方向，属于后续独立议题，本方案不宣称已解决。

### 10.3 lag

`IssueRelation` 目前**没有 lag 字段**。新增 `lag_days = models.IntegerField(default=0)`（**单位按天，与「默认一天」的日历模型一致，不用分钟**），导出为 MSPDI `<PredecessorLink><LinkLag>`（MSPDI 以 1/10 分钟计，导出时 `lag_days × 8 × 60 × 10` 换算）。

### 10.4 「中间件」到底是什么

用户提到「可以使用中间件来支持」。这里明确：**不是 Django middleware**（那是请求管线钩子，放业务逻辑会污染所有请求），而是独立的领域层：

```text
apps/api/plane/app/scheduling/
├── calendar.py      # is_workday() / exceptions 解析
├── relations.py     # FS/SS/FF/SF 归一化、lag 校验、环检测
└── mspdi.py         # XML 生成
```

由导出端点与甘特数据接口调用，可被单测直接覆盖，不依赖 HTTP 请求上下文。

---

## 11. Migration / Seed / 实施顺序

| 阶段 | 内容 | 验收标准 |
| --- | --- | --- |
| **P0 后端地基** | `scheduling.py` 两表 + `Issue.calendar` + `Project.calendar_view` + migration + serializer + CRUD API + URL 注册 | `makemigrations` 干净；API 能建 / 查 / 改 / 删日历与例外；存量项目自动获得一份 `is_default` 日历 |
| **P1 种子数据** | 每项目 seed「中国·标准」（周一~周五）+ 可选的「泰国·标准」；导入 2026/2027 中国法定假日与泰国公共假日 | 新建项目后日历页能直接看到两套日历与例外，不需手工录入 |
| **P2 项目内日历页** | 导航项（sortOrder 6）+ `calendars/page.tsx` + 左细栏 + Segmented Control + 月历 + Popover + 例外表 + 更多菜单 + 导入下拉 | 与 `docs/prototype/calendar-ui.html` v3 逐项对齐；全部用第 6 节清单里的组件 |
| **P3 工作项 + 甘特** | `calendar-select.tsx` + `sidebar-sections.tsx` 加行 + `BlockRow` 行级底纹 | 详情页 / peek 概览都能改日历；甘特里中泰两行底纹不同、任务条连续 |
| **P4 导出** | `IssueRelationChoices` 扩 SF + `lag_days` + `app/scheduling/` + MSPDI 端点 | 生成的 XML 能被 MS Project 打开；Calendars / Tasks / PredecessorLink 三段齐全 |

**每一步单独 commit**，便于单人本地维护时回溯（不做一次性大提交）。

---

## 12. 设计评审：采纳 / 部分采纳 / 未采纳

| 评审意见 | 处理 | 说明 |
| --- | --- | --- |
| 页面浅灰底 `#F7F8FA`、白卡浮起 | ✅ 采纳 | v3 已改 |
| 品牌主色、去掉浏览器默认 focus blue | ✅ 采纳 | `#2F6FEB` |
| 副标题灰度太浅、对比度不足 | ✅ 采纳 | 加深 secondary 文字 |
| Tag 浅底 + 深字（放假橙 / 补班蓝） | ✅ 采纳 | `--hol / --hol-t`、`--makeup / --makeup-t` |
| 非工作日极浅灰，别用脏灰 | ✅ 采纳 | `--nowork:#F7F8FA` |
| 选中态去掉粗蓝 outline | ✅ 采纳 | 浅品牌色填充 + 数字加粗 |
| 7 个孤立按钮 → Segmented Control | ✅ 采纳 | `propel/button-group` |
| 「双休制」做小 Tag | ✅ 采纳 | `propel/badge` |
| 月份导航用图标、图例用色块 | ✅ 采纳 | `propel/icon-button` + 色块 |
| 重命名 / 删除收进 `⋯`，删除标红 | ✅ 采纳 | `propel/menu` |
| 表格表头浅灰底 | ✅ 采纳 | `propel/table` |
| 顶部只留「导入公共假日」主按钮 | ✅ 采纳 | |
| 标题 20px+，副信息跟小字/Tag | ✅ 采纳 | |
| 左栏选中加粗 + 左侧高亮条 | ✅ 采纳 | |
| 8/16/24px 间距网格 | ✅ 采纳 | |
| 底部悬浮单日设置 → 点日期弹 Popover | ✅ 采纳 | Playwright 已验证 `popover visible: 1 {"w":196,"h":144,"inView":true}` |
| 多选提示做成快捷操作条 | ⚠️ 部分 | 原型里只有提示文案，**真实交互未落地** |
| 左栏改「侧边细栏」 | ✅ 采纳 | 细栏方案 |
| 左栏改成「Tab 切换」 | ❌ 未采纳 | 与「日历一直显示、需要可以选择」冲突 |
| 例外日期做成日历旁抽屉 / 浮层 | ❌ 未采纳 | 会遮住月历，同样违反「日历一直显示」 |
| 悬停日期格子出现加号 | ❌ 未采纳 | 与「单击弹 Popover」交互冲突 |

### ClickUp 借鉴边界

| 借鉴 | 不借鉴 |
| --- | --- |
| 「导入公共假日」入口 | 工作空间级只有一套日历 |
| 例外区分「公共假日 / 自定义」来源 | 单国家假日限制 |
| 多选日期一次标记 | 小时容量 / 班次 |
| 日历 UI：日期数字、Today 高亮、月度统计、彩色小图例 | 事件条、`+N more`、按状态上色、过去任务淡化 |

### MS Project 借鉴边界

| 借鉴 | 不借鉴 |
| --- | --- |
| 项目级日历 + 例外日期的概念 | 「更改工作时间」模态对话框 |
| 日历可被任务单独引用 | 工作时间段 / 24 小时日历 |
| 前后置关系类型 | 自动正排 / 逆排引擎 |

---

## 13. 尚未落地 / 已知风险

1. **本文是方案，不是实现**。`scheduling.py`、migration、seed、API、前端页面、`calendar-select.tsx` 均**尚未写入**。
2. **原型里是假数据**：多日期批量标记、导入公共假日都只是提示 / alert，没有真实灌数与持久化。
3. **`calendar_view` 特性开关未建**，导航项目前不会显示。
4. **SS / FF 语义近似**，不是 MS Project 严格等价；`lag_days` 落地前导出不带 lag。
5. **月历网格自绘**是唯一无法完整复用 `propel/calendar` 的地方，后续 propel 若开放 styling props 可回迁。
6. **上一轮 Wiki 无边框改造的副作用仍在**：`app/(all)/[workspaceSlug]/(projects)/layout.tsx` 去掉了 `rounded-lg border border-subtle`，导致**所有项目页面**都全出血，不只是 Wiki。尚未按路由收窄，需单独修一次。
7. 甘特底纹在 `BlockRow` 的具体插入位置，实现时需对照 `block-row.tsx:80-121` 的实际 JSX 结构再确认一次（本次只核查到 `:1-80`）。

---

## 14. 相关文件

| 文件 | 说明 |
| --- | --- |
| `docs/prototype/calendar-ui.html` | 可交互原型 v3（项目级导航 · 左细栏 · 工作时间 · 例外表 · 月历 Popover · 工作项属性 · 甘特按行底纹） |
| `docs/prototype/calendar-plan.md` | 本文件 |
| `apps/web/components/workspace/sidebar/project-navigation.tsx` | 导航真实落点 |
| `apps/web/components/issues/issue-detail/sidebar-sections.tsx` | 「属性 / 详情」分组真实落点 |
| `apps/api/plane/db/models/issue.py` | 关系类型与 `Issue` 模型 |
| `apps/api/plane/app/urls/exporter.py` | 导出端点落点 |

---

## 15. 下一步

按 **P0 → P1** 开工（后端两张表 + migration + CRUD + seed），先让日历数据真实存在，再接前端页面。

在动 P0 之前，唯一需要你拍板的是：**「工作项日历选择」允许新增一个 `calendar-select.tsx` 业务装配文件（不新建任何自定义控件），还是必须零新增文件、直接内联 `Select`？** 我建议前者。
