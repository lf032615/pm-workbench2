# Plane CE 项目工作日历支持方案（仅日历）

| 文档 | 说明 |
|---|---|
| 日期 | 2026-12-07 |
| 状态 | 修订后评审 — 仅保留 P0–P3 日历范围，入口与单工作项修改位置已明确 |
| 范围 | 单人自部署 · 项目级工作日历 · 工作项日历属性 · 行级甘特非工作日 |
| 交互原型 | `docs/prototype/calendar-ui.html`（演示数据，非官方节假日依据） |

---

## 1. 背景与目标

Plane CE 没有“日历”概念：工作项只有 `start_date / target_date`，甘特按自然日渲染。本方案只增加项目级日历配置、工作项日历归属和非工作日展示，并打通：

1. 项目可维护多个工作日历，包括每周工作日、指定日期的放假或补班。
2. 项目有且只有一个默认日历；未显式指定日历的工作项使用默认日历。
3. 工作项可在详情页或 Peek 的“属性 → 详情”中显式选择日历；仅配置归属，不自动修改起止日期。
4. 甘特按每个工作项生效日历，在**该行**渲染非工作日底纹，不改变任务条颜色。
5. 公共假日导入同时支持放假和调休补班，并有预览、幂等和冲突策略。

本阶段明确不做：自动调度、关键路径、资源分配、跨项目日历共享、排期关系/lag 扩展、MS Project/MSPDI 导出。原 P4a/P4b 全部取消，Plane 不根据日历重算工作项日期。

## 2. 源码核查与本轮修正

| 结论 | 源码依据与修正 |
|---|---|
| 项目导航落点成立 | 当前 `project-navigation.tsx` 的顺序为工作项=1、周期=2、模块=3、视图=4、页面=5；日历插入视图之后使用 5，页面顺延为 6。图标使用已存在的 `CalendarOutline`。 |
| 工作项属性落点成立 | `apps/web/components/issues/issue-detail/sidebar-sections.tsx` 同时服务详情页和 Peek，修改一处即可覆盖两处。 |
| 甘特行级底纹落点成立 | `gantt-chart/blocks/block-row.tsx` 负责行背景；任务条在后续 `z-[5]` 层。纵向虚拟化复用 `block-row-list.tsx` 的 `RenderIfVisible`。 |
| **月历不需要自绘** | Propel `CalendarProps` 仅省略 `className/style/classNames` 等，`modifiers`、`modifiersClassNames`、`components` 仍由 `DayPickerProps` 提供并向下传递。使用 `Calendar + modifiers + components.Day/DayButton`。 |
| **不新增日历选择 UI 组件** | 在工作项 sidebar 内直接使用现有 `@plane/blocks/select` 组装业务数据；当前只有这一处业务调用。出现第三个调用点后再抽共享适配器。 |
| 页面骨架必须复用 | 使用 `AppHeader`、`ContentWrapper`、`Breadcrumbs`、`Header`，不自造顶栏和项目侧栏；兼容 Plane 的左侧/Tabbed 项目导航。 |
| Issue 数据链需补全 | 除模型外，还需序列化器、查询 `.values(...)` 字段、`TBaseIssue`、前端更新 payload、store 和活动记录 mapper。 |

## 3. 数据模型

新文件 `apps/api/plane/db/models/calendar.py`。日历和例外均继承 `ProjectBaseModel`，与现有 project/workspace 归属、软删除和权限查询保持一致。

```python
class ProjectCalendar(ProjectBaseModel):
    name = models.CharField(max_length=255)
    timezone = models.CharField(max_length=64)
    working_days = models.JSONField(default=list)  # ISO 1=Mon … 7=Sun
    is_default = models.BooleanField(default=False)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["project"],
                condition=models.Q(is_default=True, deleted_at__isnull=True),
                name="uniq_active_default_calendar_per_project",
            )
        ]


class ProjectCalendarException(ProjectBaseModel):
    calendar = models.ForeignKey(
        "db.ProjectCalendar", on_delete=models.CASCADE, related_name="exceptions"
    )
    date = models.DateField()
    working = models.BooleanField(default=False)
    name = models.CharField(max_length=255)
    source = models.CharField(max_length=32, default="custom")

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["calendar", "date"],
                condition=models.Q(deleted_at__isnull=True),
                name="uniq_active_calendar_exception_date",
            )
        ]
```

规则：

- `working_days` 必须是 1–7 的去重数组；空数组表示全周均非工作日，是否允许由产品验收决定。
- `source` 暂限 `custom / public_holiday`；公共导入服务另外保存国家、年份和数据版本，避免无法追溯。
- 例外优先于每周规则；同一天只有一条生效例外。
- 恢复软删除日历或例外时也必须经过唯一性校验。

### 3.1 Issue 字段

`apps/api/plane/db/models/issue.py`：

```python
calendar = models.ForeignKey(
    "db.ProjectCalendar",
    on_delete=models.SET_NULL,
    null=True, blank=True,
    related_name="issues",
)
```

`NULL` 表示使用项目默认日历。保存时验证 `calendar.project_id == issue.project_id`；项目迁移工作项时必须重新校验或清空跨项目日历。

### 3.2 默认日历约束

采用事务服务，不把“唯一默认”寄托于布尔注释：

- 数据迁移为所有存量项目创建 `周一至周五` 默认日历；新项目创建走同一服务。
- 设置新默认时，在事务内锁定项目日历集合并完成新旧切换。
- 删除默认日历后，若仍有其他日历，原子提升一个为默认；删除最后一个后允许“无日历”，工作项和甘特退回自然日显示。
- 新建项目默认时区继承 `Project.timezone`，不统一硬编码 `Asia/Shanghai`。
- 默认日历的创建、切换、删除和恢复均有并发测试。

### 3.3 Issue 读写与活动记录

必须同步修改：

- `IssueCreateSerializer`：写字段、同项目验证。
- `IssueSerializer`、`IssueListDetailSerializer`：输出 `calendar_id`。
- Issue list/create/retrieve 等显式 `.values(...)` 字段集合。
- `packages/types/src/issues/issue.ts` 及相关部分类型。
- Issue store 的更新 payload、详情/列表缓存失效与甘特数据装配。
- `issue_activities_task.py` 增加 calendar 变更记录；删除日历触发 `SET_NULL` 时明确是否记录系统变更。

## 4. API

`apps/api/plane/app/views/calendar.py`、`serializers/calendar.py`、`urls/calendar.py`，挂载至 `urls/__init__.py`。

```
GET    /api/workspaces/:slug/projects/:projectId/calendars/
POST   同上
PATCH  /.../calendars/:calendarId/
DELETE /.../calendars/:calendarId/
PUT    /.../calendars/:calendarId/exceptions/
POST   /.../calendars/:calendarId/seed/
```

约束：

- ViewSet 查询同时绑定 `workspace__slug` 与 `project_id`，不能只凭 UUID 操作跨项目对象。
- `PUT exceptions` 接收完整集合，在事务中执行增删改；验证日期、名称、source、重复日期和恢复冲突。
- seed 请求包含 `country`、`year`、`overwrite=false`；返回新增、更新、跳过及冲突明细。
- 公共导入默认不覆盖 `custom` 例外；冲突必须在预览中显式选择。
- 工作项日历更新复用现有 Issue PATCH，不新增平行更新入口。

## 5. 前端入口、路由与信息架构

### 5.1 项目级日历入口

“日历”是项目主导航的一级业务入口，与周期、模块、视图同阶，不放在工作区设置，也不把“项目设置 → 功能”作为唯一入口。功能开关只控制显隐，日历管理页面本身位于项目工作区。

```text
项目
├─ 工作项        sortOrder: 1
├─ 周期          sortOrder: 2
├─ 模块          sortOrder: 3
├─ 视图          sortOrder: 4
├─ 日历          sortOrder: 5  ← 项目级日历配置
└─ 页面          sortOrder: 6  ← 原 sortOrder: 5，顺延
```

源码落点：

- `ProjectFeaturesList` 增加 `calendar_view`，本方案默认开启；补类型、i18n 和项目功能开关。
- `ProjectNavigation` 在 `views` 后、`pages` 前增加“日历”，`key: calendar`、`icon: CalendarOutline`、`sortOrder: 5`；`pages` 改为 6。
- 入口对 ADMIN/MEMBER 可见；页面读取权限按项目成员控制，新建、修改、导入、设默认和删除仅 ADMIN 可执行。
- `app/routes/core.ts` 增加 `projects/:projectId/calendars`，对应 URL `/{workspaceSlug}/projects/{projectId}/calendars`。
- 页面文件采用现有模块页结构：
  - `calendars/layout.tsx`：`AppHeader + ContentWrapper`
  - `calendars/header.tsx`：面包屑“项目 / 日历”、导入、新建
  - `calendars/page.tsx`：业务工作区
  - `calendars/mobile-header.tsx`：移动端入口
- 服务与状态放在 `apps/web/services/scheduling/` 和对应 MobX store；不在页面内直接散落请求。

### 5.2 单工作项日历入口

单工作项不进入上述项目设置页修改，而是在工作项详情页或 Peek 右侧属性区直接选择：

```text
工作项详情 / Peek
└─ 属性
   └─ 详情
      ├─ 父项
      ├─ 标签
      └─ 工作日历  [项目默认（中国标准工作日历）⌄]  ← 单工作项覆盖
```

这里只修改当前工作项的 `calendar_id`，不修改项目默认日历，也不跳转到项目日历管理页。具体组件与交互见第 7 节。

## 6. 日历页面与 Plane 视觉规范

### 6.1 布局

```
AppHeader：项目 / 日历                         [导入公共假日] [新建日历]
├─ 日历列表（约 200px，可折叠）
└─ 当前日历：名称 / 默认标记 / 工作制 / 时区
   ├─ 工作周 ButtonGroup
   ├─ 主区：月历（左，主要工作区）
   └─ 辅助区：例外列表（右，320–360px；窄屏移至下方）
```

月历为主，例外为次；桌面不使用“灰画布＋多白卡”，采用 Plane 的 surface 全出血和细分隔线。移动端日历列表改为横向选择区，例外表置于月历下方。

### 6.2 视觉 token

生产实现使用 Plane/Propel 语义 token，不写死品牌色：

| 用途 | Token |
|---|---|
| 页面/面板 | `bg-surface-1`、`bg-surface-2` |
| 内嵌区域/非工作日 | `bg-layer-1`、`bg-layer-2` |
| 边框 | `border-subtle`、`border-strong` |
| 文字 | `text-primary`、`text-secondary`、`text-placeholder` |
| 主操作/选中 | `bg-accent-primary`、`bg-accent-subtle` |
| 放假 | `bg-warning-subtle` + warning 文字 |
| 补班 | `bg-info-subtle` + info 文字 |
| 字体 | `font-body`（Inter Variable） |

控件圆角沿用 Propel，通常 6px；Popover/Dialog 使用现有组件规格。

### 6.3 交互细则

- 工作周使用 `ButtonGroup`；选中项为 accent-subtle，而非五个实心蓝按钮，并设置 `aria-pressed`。
- 月历复用 Propel `Calendar`：
  - `modifiers`：weekly-off / holiday / make-up / today。
  - `modifiersClassNames`：映射 Plane 语义 class。
  - `components.Day/DayButton`：例外名称、Tooltip 和受控 Popover 锚点。
- 日期格建议 48–56px 高，辅助文字至少 11px；连续假日仅首格显示名称，其余通过 Tooltip 查看。
- 选中日期使用内框，不覆盖放假/补班底色；键盘焦点与选中态分离。
- 单一受控 Popover：工作日只显示“设为非工作日”，非工作日只显示“设为工作日”；无例外时不显示“删除例外”。
- 例外表支持按日期排序、年份筛选、搜索、编辑、删除、点击定位月份及空态。
- 公共假日通过 Dialog：国家/年份 → 预览新增/更新/跳过/冲突 → 确认导入。原型中的日期均为演示数据。
- 框选日期、批量编辑属于 P2 后续增强，不在当前原型中伪装为已支持。

## 7. 工作项日历属性

直接修改 `IssueDetailSidebarSections`，该组件同时服务详情页与 Peek。字段放在 `IssueDetailSidebarGroup label="详情"` 内，位于“父项、标签”之后；若启用估算，则位于“估算”之前。不放到“项目结构”分组，因为工作日历不是周期或模块。

- 使用 `SidebarPropertyListItem icon={CalendarOutline} label="工作日历"` 呈现，与截图中的属性行保持同一密度。
- 直接使用现有 `@plane/blocks/select`，`variant="select-ghost-md"`，沿用其他属性选择器的宽度和禁用态。
- 第一项固定为“项目默认（{默认日历名称}）”，值为 `null`；其后列出当前项目未删除日历，值为各自 `calendar_id`。
- 未显式指定时显示“项目默认（{默认日历名称}）”，而不是空白或“无”；显式指定后显示所选日历名称。
- 变更只调用现有 `issueOperations.update(..., { calendar_id: value })`，更新当前工作项；项目默认日历和其他工作项不受影响。
- 当前项目日历不可用时显示“项目默认（未配置）”并回退自然日；跨项目日历不进入选项，后端仍必须再次校验。
- 无编辑权限、归档或只读 Peek 中禁用选择；失败时回滚显示值并沿用现有 toast。
- 在现有 sidebar 文件内完成数据装配，**本阶段不新增 `calendar-select.tsx`**；沿用 loading、错误处理和 MobX 缓存刷新流程。

## 8. 甘特底纹

修改 `block-row.tsx`，复用现有 block 集合和 `RenderIfVisible`：

1. 从 `block.data.calendar_id` 与项目默认日历解析生效日历。
2. 当前 block 的日期单元才参与渲染；非当前 block 返回 `null`。
3. 每周重复规则按日历预生成时间区间，例外按稀疏日期集合索引，避免每行每天重复全量计算。
4. 底纹层 `absolute inset-0 pointer-events-none`，位于任务条下方；不改 Task bar 颜色。
5. 行级只表达统一的“非工作日”，不把黄色/蓝色例外色铺满整个甘特。
6. 复用 `ganttContainerRef`、当前可见范围和现有垂直虚拟化；另做大数据量性能测试。
7. 工作项无起止日期、跨月、日历切换、默认日历变化、无日历和滚动缩放均纳入验收。

## 9. 组件复用清单

| 场景 | 复用 |
|---|---|
| 页面骨架 | `AppHeader`、`ContentWrapper`、`Breadcrumbs`、`Header` |
| 日历列表 | `List`、`ListItem`、`ListItemButton` |
| 工作周 | `ButtonGroup`、`ButtonGroupButton` |
| 月历 | `Calendar + modifiers + components` |
| 日期操作 | 一个受控 `Popover` |
| 例外列表 | `Table`、现有筛选/空态模式 |
| 新建/导入/确认 | `Dialog`、`Input`、`Select`、`Menu` |
| 图标按钮/标签 | `IconButton`、`Badge` |
| 工作项属性 | `SidebarPropertyListItem`、现有 `@plane/blocks/select` |
| 日期范围（后续） | `DateSelect`、`DateRangeSelect` |
| 甘特 | `BlockRow`、`RenderIfVisible` |
| 反馈 | `setToast`、现有 loading/error/empty 模式 |

允许新增的是日历业务页面、数据服务/store、后端模型和领域逻辑；不新增另一套视觉控件。

## 10. 分阶段实施

| 阶段 | 内容 | 验收重点 |
|---|---|---|
| P0 | 模型、迁移、存量/新项目默认日历、功能开关 | 默认唯一、软删除/恢复、同项目校验、完整 Issue 数据链 |
| P1 | Calendar CRUD、例外事务保存、seed 服务 | 权限、并发、幂等、冲突保护、导入补班 |
| P2 | 日历页面 | Propel 复用、浅色/暗色/自定义主题、响应式、键盘与空态 |
| P3 | 工作项日历＋甘特底纹 | 属性入口、默认回退、缓存刷新、任务条可点、大数据量性能 |

## 11. 测试清单

- 同一项目不能出现两个生效默认日历；并发切换安全。
- 软删除后可重建同日期例外；恢复冲突有明确错误。
- 工作项不能绑定其他项目日历；项目迁移处理正确。
- 未指定日历的工作项回退默认；默认变更后列表和甘特同步刷新。
- 例外优先级、每周规则、调休补班和跨月渲染正确。
- 公共导入重复执行不制造重复或软删除冲突，自定义例外默认不被覆盖。
- 月历键盘操作、Popover 焦点返回、Dialog Esc、暗色与移动端通过。
- 项目导航顺序为工作项、周期、模块、视图、日历、页面；入口权限与功能开关正确。
- 工作项详情与 Peek 均在“属性 → 详情”显示工作日历，更新只影响当前工作项。
- 甘特底纹不遮挡任务条，长项目和大量行无明显性能退化。

## 12. 本轮已确定事项

1. 使用 `CalendarOutline`。
2. 月历复用 Propel Calendar，不自绘生产月历控件。
3. 工作项选择器直接在现有 sidebar 内组装现有 Select，不新增 UI 组件文件。
4. 月历在左、例外表在右，窄屏上下排列。
5. 甘特仅显示统一非工作日底纹，不按日历给任务条换色。
6. P0 即完成默认日历数据迁移；公共假日数据导入仍属 P1。
7. 本阶段仅实施 P0–P3；原 P4a/P4b、MSPDI 导出和排期关系/lag 扩展全部取消。
8. 项目级入口固定在“视图”之后、“页面”之前，与周期、模块、视图同阶。
9. 单工作项在工作项详情或 Peek 的“属性 → 详情 → 工作日历”中选择，只更新当前工作项。
