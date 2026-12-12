# OPCERP 桌面安装（Windows）
# 将仓库复制到用户目录，创建开始菜单/桌面快捷方式，依赖 Docker Desktop。
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..\..")).Path
$InstallDir = Join-Path $env:LOCALAPPDATA "OPCERP"
$DockerDir = Join-Path $InstallDir "install\docker"
$LauncherPs1 = Join-Path $InstallDir "install\desktop\windows\Start-OPCERP.ps1"

Write-Host "========================================"
Write-Host " OPCERP 桌面安装"
Write-Host "========================================"
Write-Host "安装目录: $InstallDir"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Warning "未检测到 Docker Desktop。安装完成后请先安装并启动 Docker，再运行「启动 OPCERP」。"
  Write-Host "下载: https://www.docker.com/products/docker-desktop/"
}

Write-Host "正在同步文件到安装目录…"
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

# 使用 robocopy 排除无关大目录
$excludeDirs = @(".git", "node_modules", ".venv", "venv", "dist", "__pycache__", ".pytest_cache", "frontend\node_modules")
$xd = @()
foreach ($d in $excludeDirs) { $xd += @("/XD", $d) }
& robocopy $RepoRoot $InstallDir /MIR /NFL /NDL /NJH /NJS /nc /ns /np @xd | Out-Null
# robocopy 退出码 0-7 通常表示成功
if ($LASTEXITCODE -ge 8) {
  Write-Error "复制文件失败（robocopy exit $LASTEXITCODE）"
}

# 首次生成 .env
$envFile = Join-Path $DockerDir ".env"
$envExample = Join-Path $DockerDir ".env.example"
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
  Copy-Item $envExample $envFile
  $secret = python -c "import secrets; print(secrets.token_hex(32))" 2>$null
  $dbPass = python -c "import secrets; print(secrets.token_hex(24))" 2>$null
  if (-not $secret) { $secret = -join ((1..64) | ForEach-Object { "{0:x}" -f (Get-Random -Max 16) }) }
  if (-not $dbPass) { $dbPass = -join ((1..48) | ForEach-Object { "{0:x}" -f (Get-Random -Max 16) }) }
  (Get-Content $envFile) `
    -replace '^SECRET_KEY=.*', "SECRET_KEY=$secret" `
    -replace '^DB_PASSWORD=.*', "DB_PASSWORD=$dbPass" |
    Set-Content $envFile -Encoding UTF8
}

function New-Shortcut($Path, $Target, $Args, $WorkDir, $Icon) {
  $shell = New-Object -ComObject WScript.Shell
  $sc = $shell.CreateShortcut($Path)
  $sc.TargetPath = $Target
  if ($Args) { $sc.Arguments = $Args }
  $sc.WorkingDirectory = $WorkDir
  if ($Icon) { $sc.IconLocation = $Icon }
  $sc.Save()
}

$desktop = [Environment]::GetFolderPath("Desktop")
$programs = Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\OPCERP"
New-Item -ItemType Directory -Force -Path $programs | Out-Null

$pwsh = (Get-Command powershell).Source
New-Shortcut (Join-Path $desktop "启动 OPCERP.lnk") $pwsh "-NoProfile -ExecutionPolicy Bypass -File `"$LauncherPs1`"" $InstallDir $null
New-Shortcut (Join-Path $programs "启动 OPCERP.lnk") $pwsh "-NoProfile -ExecutionPolicy Bypass -File `"$LauncherPs1`"" $InstallDir $null
New-Shortcut (Join-Path $programs "停止 OPCERP.lnk") $pwsh "-NoProfile -ExecutionPolicy Bypass -File `"$(Join-Path $InstallDir 'install\docker\stop.ps1')`"" (Join-Path $InstallDir "install\docker") $null

Write-Host ""
Write-Host "安装完成。"
Write-Host "- 桌面快捷方式: 启动 OPCERP"
Write-Host "- 安装目录: $InstallDir"
Write-Host "请确认 Docker Desktop 已运行，然后双击「启动 OPCERP」。"
