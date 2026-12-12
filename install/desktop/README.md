# OPCERP 桌面安装包

给最终客户「双击启动」的体验。底层仍使用 Docker 运行 PostgreSQL / 后端 / 前端（最稳妥），桌面层负责：

- 安装到本机目录
- 生成桌面/开始菜单快捷方式
- 一键启动、打开浏览器
- 可选：用 PyInstaller 打成 `OPCERP.exe` 启动器

## 客户侧要求

1. 安装并启动 **Docker Desktop**（Windows / macOS）或 Docker Engine（Linux）
2. 解压交付包后运行对应平台的安装脚本

## 安装

### Windows

以管理员或普通用户在 PowerShell 中：

```powershell
cd install\desktop\windows
.\Install-OPCERP.ps1
```

然后双击桌面上的 **启动 OPCERP**。

卸载：

```powershell
.\Uninstall-OPCERP.ps1
# 同时删库：.\Uninstall-OPCERP.ps1 -PurgeData
```

### macOS

```bash
cd install/desktop/macos
chmod +x *.sh
./install.sh
```

双击桌面 **启动 OPCERP.command**。

### Linux

```bash
cd install/desktop/linux
chmod +x *.sh
./install.sh
```

终端执行 `opcerp`，或从应用菜单启动。

## 厂商打包（生成客户 zip）

在开发机仓库根目录：

```bash
# macOS / Linux
chmod +x install/desktop/build.sh
./install/desktop/build.sh
```

```powershell
# Windows
.\install\desktop\build.ps1
```

产物：`dist/desktop/opcerp-desktop-YYYYMMDD.zip`

可选安装 PyInstaller 以附带启动器二进制：

```bash
pip install pyinstaller
```

## 说明

- 桌面包 = 启动器 + 完整 OPCERP 源码/编排；**不是**把 PostgreSQL 塞进单个 exe
- 首次启动会构建镜像，时间较长；之后启动较快
- 浏览器地址默认 http://localhost
