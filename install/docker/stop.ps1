$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $MyInvocation.MyCommand.Path)
docker compose stop
Write-Host "OPCERP 已停止"
