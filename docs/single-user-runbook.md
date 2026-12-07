# Plane 单用户本地版 — 运行手册

本仓库是 Plane v1.5.1 的单用户本地化分叉（分支 `single-user`，计划见 `docs/single-user-refactor-plan.md`）。目标形态：单账号、多工作区、SQLite 存储、本地文件附件、本地 Celery worker/beat，无 PostgreSQL/Redis/RabbitMQ/MinIO/SMTP 依赖；AI 与外部 connector 为可选外部能力，未配置不阻塞启动。

## 一键脚本（Windows · 双击 bat 即用）

仓库根目录有三个 `.bat`，**双击即用**（内部调用 `scripts/` 下的同名 PowerShell 脚本）：

- `setup.bat` —— 首次配置（只跑一次）：装依赖 → 生成 .env → 建库 → 建账号 → 前端构建检查
- `start.bat` —— 日常启动：清理旧进程 → API:8000 + worker + beat + 前端:3000，并自动打开浏览器
- `stop.bat` —— 一键停止

等价的 PowerShell 命令行方式：

```powershell
# 首次配置（只跑一次）：装依赖 → 生成 .env → 建库 → 建账号 → 前端构建检查
powershell -ExecutionPolicy Bypass -File scripts\setup.ps1
# 可自定义账号：... -Email you@local -Password "你的密码" -Name "Your Name"

# 日常启动：清理旧进程 → API:8000 + worker + beat + 前端:3000（各占一个窗口）
powershell -ExecutionPolicy Bypass -File scripts\start.ps1
# 变体：-NoWorker（纯浏览，不开后台任务）｜ -NoWeb（不开前端）

# 停止全部进程
powershell -ExecutionPolicy Bypass -File scripts\stop.ps1
```

`start.ps1` 会自己解析 `.env.single-user` 注入环境（Django settings 只读进程环境，不自动读 .env 文件），并在启动前清掉旧 worker/beat（避免两个 beat 抢同一 schedule 文件互崩）。以下手动命令是脚本内部做的事，供非 Windows 环境参考。

## 进程拓扑（全部本机）

1. Django API（runserver 或 uvicorn/wsgi）:8000
2. Vite/Web dev server :3000（或 `pnpm --filter web build` 后静态托管）
3. Celery worker（`--pool=solo --concurrency=1`）
4. Celery beat（PersistentScheduler）

## 环境要求

- Python 3.12（`pyproject.toml` 要求 >=3.12,<3.13）
- Node + corepack/pnpm
- **DATA_ROOT 必须放在支持 POSIX 文件锁的本地盘**（默认 `apps/api/data/`）。FUSE/网络挂载会导致 SQLite 和 celery sqlite broker 静默锁失败（worker 收到任务 1 秒内退出）。

## 后端启动

```bash
cd apps/api
uv sync                     # 或 pip install -e . 的等效方式；见 pyproject.toml
cp ../../.env.single-user .env  # 按需修改 SECRET_KEY/密码等

export DJANGO_SETTINGS_MODULE=plane.settings.single_user
python manage.py migrate
python manage.py seed_single_user --email you@local --password "本地密码" --name "Your Name"
python manage.py runserver 8000
```

`.env.single-user` 关键项：`DJANGO_SETTINGS_MODULE=plane.settings.single_user`、`DATA_ROOT`（留空用默认 `apps/api/data`）、AI 的 `LLM_*`（可选）。

## 前端启动

```bash
corepack enable
corepack pnpm install
corepack pnpm --filter web dev      # 开发模式 :3000
corepack pnpm --filter web build    # 生产构建
```

## Celery worker / beat

```bash
cd apps/api
export DJANGO_SETTINGS_MODULE=plane.settings.single_user
celery -A plane worker -l info --pool=solo --concurrency=1
celery -A plane beat -l info --schedule "$DATA_ROOT/celerybeat-schedule"
```

注意：重启 beat 前先杀干净旧 beat 进程，两个 beat 抢同一 shelve 文件会互崩。

## 数据与运行时产物

`DATA_ROOT`（默认 `apps/api/data/`）下：`plane.sqlite3`（业务库）、`celery-broker.sqlite`（broker）、`celerybeat-schedule`（beat 计划）、`uploads/`（附件）、`cache/`（FileBasedCache）。该目录整体 git-ignore。

## 已移除的外部依赖

PostgreSQL（psycopg/dj-database-url）、Redis（redis/django-redis）、RabbitMQ、S3/MinIO（django-storages/boto3）、SMTP（通知与邮件任务）、channels（实时协作在 P1 移除）、scout-apm 与 OpenTelemetry（遥测）。数据库只有 SQLite 一种受支持路径；生产 Postgres settings 文件保留仅作上游参考，不再验收。
