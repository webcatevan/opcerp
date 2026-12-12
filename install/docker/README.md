# OPCERP Docker 安装包

适合服务器或已安装 Docker 的电脑。一键拉起 PostgreSQL、后端、前端。

## 环境要求

| 软件 | 版本 |
| --- | --- |
| Docker Desktop / Engine | 20.10+ |
| Docker Compose | v2（`docker compose`） |

## 安装（推荐）

在仓库根目录已就绪的前提下：

**macOS / Linux**

```bash
cd install/docker
chmod +x *.sh
./install.sh
```

**Windows（PowerShell）**

```powershell
cd install\docker
.\install.ps1
```

安装完成后浏览器打开：**http://localhost**  
首次访问创建管理员账号。

## 日常运维

| 操作 | macOS / Linux | Windows |
| --- | --- | --- |
| 启动 | `./start.sh` | `.\start.ps1` |
| 停止 | `./stop.sh` | `.\stop.ps1` |
| 卸载 | `./uninstall.sh` | `.\uninstall.ps1` |
| 清空数据卸载 | `./uninstall.sh --purge` | `.\uninstall.ps1 -Purge` |

## 配置

配置文件：`install/docker/.env`（由安装脚本从 `.env.example` 生成）。

- `SECRET_KEY` / `DB_PASSWORD`：安装时自动随机生成，请勿提交到公开仓库
- 局域网访问：修改 `ALLOWED_ORIGINS`、`FRONTEND_URL` 为实际 IP 或域名
- 改端口：设置 `HTTP_PORT=8080` 等（映射到前端容器）

## 说明

- 首次 `install` 会构建镜像，耗时取决于网络与机器性能
- 上传文件保存在仓库根目录 `uploads/`
- 数据库数据在 Docker 卷 `opcerp_pgdata`
