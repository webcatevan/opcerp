param(
  [switch]$Purge
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $MyInvocation.MyCommand.Path)

Write-Host "正在停止 OPCERP 容器…"
docker compose down

if ($Purge) {
  Write-Host "正在删除数据卷（不可恢复）…"
  docker volume rm opcerp_pgdata opcerp_config 2>$null
  Write-Host "已卸载并清空数据。"
} else {
  Write-Host "已卸载容器。数据卷仍保留。"
  Write-Host "若要清空数据: .\uninstall.ps1 -Purge"
}
