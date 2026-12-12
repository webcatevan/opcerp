# OPCERP 客户安装包

提供两种交付形态，覆盖服务器部署与车间电脑「双击启动」。

| 形态 | 目录 | 适合谁 |
| --- | --- | --- |
| **Docker 安装包** | [`docker/`](docker/) | 服务器 / 已装 Docker 的电脑，运维友好 |
| **桌面安装包** | [`desktop/`](desktop/) | Windows / macOS / Linux 客户机，快捷方式一键开 |

两者底层都跑同一套 OPCERP（PostgreSQL + API + Web）。桌面包在 Docker 之上加了安装目录与启动器。

## 快速开始

### A. Docker（推荐服务器）

```bash
cd install/docker
./install.sh          # Windows: .\install.ps1
```

浏览器打开 http://localhost

详见 [docker/README.md](docker/README.md)。

### B. 桌面（推荐客户电脑）

```bash
# Windows
cd install\desktop\windows
.\Install-OPCERP.ps1

# macOS
cd install/desktop/macos && ./install.sh

# Linux
cd install/desktop/linux && ./install.sh
```

详见 [desktop/README.md](desktop/README.md)。

## 厂商一键打 zip

在仓库根目录：

```bash
chmod +x install/package.sh
./install/package.sh
```

产物在 `dist/packages/`：

- `opcerp-docker-install-YYYYMMDD.zip`
- `opcerp-desktop-YYYYMMDD.zip`（由 desktop 构建复制）

## 客户前置条件

- **必须**：Docker Desktop（Win/Mac）或 Docker Engine（Linux）
- 首次启动需联网拉基础镜像（`postgres:16` 等）并构建应用镜像

## 架构示意

```text
客户电脑 / 服务器
  └─ Docker
       ├─ opcerp-db        PostgreSQL 16
       ├─ opcerp-migrate   数据库迁移（一次性）
       ├─ opcerp-backend   FastAPI :8000
       └─ opcerp-frontend  Web UI  :80
```
