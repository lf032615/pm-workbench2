# MPXJ 排期引擎验证报告

日期：2026-12-11  
验证对象：MPXJ 16.10.0 `org.mpxj.cpm.MicrosoftScheduler`  
验证方式：独立 Python/JPype 运行环境 + 便携版 Temurin JRE 21.0.13.1；未修改 Plane 生产代码。

## 1. 结论

**MPXJ 可以进入 Plane 后端排期适配器的下一阶段验证。** 它不替换 Plane 前端，能够作为无界面计算引擎承担当前核心子集：WBS 大纲、FS±Lag、工作日历、多前置、级联排期、自动／手动任务和 MSPDI 导出。

本轮 **42 项功能断言全部通过**，连续三次重跑均通过，另单独记录 1 项性能观察。但这证明的是“实测结果符合本轮手工推导的 MS Project 风格规则”，**不等于已经与 Microsoft Project 桌面版完成原生对照**。本机没有安装 MS Project，因此不能宣称所有场景与微软完全一致。

## 2. 环境与可复现性

- Python 3.13.16
- MPXJ 16.10.0
- JPype1 1.8.1
- Temurin JRE 21.0.13.1
- 验证脚本：`validate_mpxj.py`
- 机器可读结果：`results/validation-results.json`
- MSPDI 产物：`results/m071-mpxj-scheduled.xml`

运行方式：

```powershell
$env:JAVA_HOME = 'D:\plane\schedule-engine-validation\runtime\jdk-21.0.13.1+2-jre'
$env:PATH = "$env:JAVA_HOME\bin;$env:PATH"
& 'D:\plane\schedule-engine-validation\.venv\Scripts\python.exe' -u 'D:\plane\schedule-engine-validation\validate_mpxj.py'
```

## 3. 核心案例结果

| 案例 | 实测结果 | 判定 |
|---|---|---|
| `3FS+2D` | 前置项 2027-01-04 08:00 → 2027-01-06 17:00；后置项 2027-01-11 08:00 → 2027-01-12 17:00 | 通过 |
| FS 跨周末 | 周五完成的后置项排至周一 | 通过 |
| `FS-1D` | 后置项由正常 1 月 7 日开始提前至 1 月 6 日 | 通过 |
| 假日与 Lag | 1 月 14 日完成，`FS+1D`，1 月 15 日假日；后置项排至 1 月 19–20 日 | 通过 |
| 后置项专属日历 | 正常应 1 月 7 日开始，但后置项日历当日例外休息，实际移至 1 月 8 日 | 通过 |
| 多前置 | 取所有前置约束中最晚的可开始时间 | 通过 |
| 级联 | A → B（`FS+1D`）→ C，B、C 日期均正确 | 通过 |
| `SS+1D` | 按前置项开始后一个工作日计算 | 通过 |
| `FF+1D` | 按前置项完成后一个工作日约束后置项完成时间 | 通过 |
| 循环依赖 | 抛出 `org.mpxj.cpm.CycleException` | 通过 |

这些期望值在脚本中独立写明，并非读取 MPXJ 输出后再回填。

## 4. 项目／阶段／工作项／子工作项 WBS

综合案例按既定结构建立真实摘要层级：

```text
1                 M071 NA 15A WIFI+Power Plug
├─ 1.1            EVT · 工程验证
│  ├─ 1.1.1       可靠性试验（Task ID 3）
│  ├─ 1.1.2       试产问题闭环（Task ID 4，3FS+2D）
│  └─ 1.1.3       测试准备
│     └─ 1.1.3.1  测试工装准备
└─ 1.2            DVT · 设计验证
   └─ 1.2.1       DVT 样机验证
```

8 个节点的日期断言和 8 个 WBS 断言全部通过。MPXJ 同时生成 OutlineLevel：项目 1、阶段 2、工作项 3、子工作项 4。由此确认：**本轮 WBS 可由真实大纲层级生成，不需要把工作项行号当成 WBS，也不需要改写 Plane 的 `Issue.parent_id`。**

## 5. MSPDI 原始字段与回读

导出的 XML 已通过 XML 解析，并由 MPXJ 再读回验证。Task 4 的关键原始字段为：

```text
ID             = 4
WBS            = 1.1.2
OutlineNumber  = 1.1.2
OutlineLevel   = 3
Start          = 2027-01-11T08:00:00
Finish         = 2027-01-12T17:00:00
PredecessorUID = 3
Type           = 1          # FS
LinkLag        = 9600       # 2 × 8 × 60 × 10，十分之分钟
LagFormat      = 7          # 天
```

回读后仍保留：后置项开始日期、1 条前置关系、来源 Task ID 3、FS 类型和 `2.0d` Lag。

## 6. 对 Plane 接入最重要的行为

### 6.1 自动任务是全计划重算，不是“只推不拉”

一个已有 2027-01-20 → 2027-01-21 日期的自动后置任务，在应用 `3FS+2D` 后被重算为 2027-01-11 → 2027-01-12。

这符合自动计划的最早可行日期逻辑，但与此前 HTML 原型“只在冲突时向后推移”的算法不同。**生产接入不能直接对全项目无条件执行重算，否则可能把用户有意保留的较晚日期提前。**

### 6.2 手动任务日期会保留

同样的后置任务设为 Manually Scheduled 后，2027-01-20 → 2027-01-21 保持不变。由此建议：

- Plane 工作项增加明确的 `scheduling_mode`，不要让引擎猜测。
- 存量工作项默认手动；项目开启自动排期后，再显式选择哪些工作项进入自动计划。
- 手动任务上的依赖冲突由 Plane 单独计算和展示，不能依赖引擎自动改日期。
- 首次落地使用 `dry_run`：先返回日期变化集，确认后在一个事务中提交。

### 6.3 生产部署不推荐使用进程内 JPype

本轮 Python/JPype 仅用于快速验证。首次缓冲运行曾出现一次原生进程退出；随后完整运行和连续三次重跑均通过。为避免 JVM 生命周期、原生依赖和 Django worker 相互影响，正式方案优先采用**独立 Java 排期服务**，由 Plane Django 通过内部 API 调用。

建议职责：

- Plane Django：权限、项目数据映射、成环预检、版本控制、事务、活动记录、跨视图通知。
- Java 排期服务：无状态构建 MPXJ ProjectFile、执行 MicrosoftScheduler、返回计算结果和 MSPDI。
- Plane 现有 React/MobX 甘特：发送操作、展示关系与冲突、应用返回的日期变化集；不替换 UI 组件。

## 7. 性能观察

1000 个单任务组成的连续依赖链，单纯 `MicrosoftScheduler.schedule` 本机三次耗时：

- 38.49ms
- 55.16ms
- 44.09ms

该数字不含 Plane 数据装配、JVM 启动、网络、XML 序列化和数据库写入，不能作为生产端到端性能承诺。

## 8. 尚未完成的验收

1. 使用 Microsoft Project 桌面版打开随附 MSPDI，检查首次显示及再次 Recalculate 后日期是否一致。
2. 对实际进度、已完成任务、拆分任务、重复任务、资源平衡等本轮未覆盖能力另做测试。
3. 用真实 Plane 工作日历数据验证每日工作时段、半天例外和跨时区行为。
4. 做 1000／5000 工作项的端到端性能、并发版本冲突和事务回滚测试。
5. 回归任务列表、看板、日历、工作项详情、模块和 Epic 甘特，确保只发生预期的数据联动。

## 9. 阶段门禁建议

当前结论允许进入“Plane 后端适配器 PoC”，不建议直接全量上线。生产门禁应为：

- MS Project 原生对照通过当前业务范围；
- 自动／手动模式和 `dry_run` 变化集评审通过；
- 现有其他视图回归通过；
- 真实项目数据与性能测试通过。

官方参考：

- https://www.mpxj.org/howto-use-cpm/
- https://www.mpxj.org/howto-start-python/
- https://www.mpxj.org/
