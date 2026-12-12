param([switch]$PurgeData)
$ErrorActionPreference = "Stop"

$InstallDir = Join-Path $env:LOCALAPPDATA "OPCERP"
$DockerDir = Join-Path $InstallDir "install\docker"

Write-Host "正在停止服务…"
if (Test-Path (Join-Path $DockerDir "docker-compose.yml")) {
  Set-Location $DockerDir
  docker compose down 2>$null
  if ($PurgeData) {
    docker volume rm opcerp_pgdata opcerp_config 2>$null
  }
}

$desktop = [Environment]::GetFolderPath("Desktop")
$programs = Join-Path ([Environment]::GetFolderPath("StartMenu")) "Programs\OPCERP"
Remove-Item (Join-Path $desktop "启动 OPCERP.lnk") -ErrorAction SilentlyContinue
Remove-Item $programs -Recurse -Force -ErrorAction SilentlyContinue

if (Test-Path $InstallDir) {
  Remove-Item $InstallDir -Recurse -Force
  Write-Host "已删除安装目录: $InstallDir"
}

Write-Host "卸载完成。"
if (-not $PurgeData) {
  Write-Host "提示: Docker 数据卷可能仍在。清空数据请加 -PurgeData"
}
