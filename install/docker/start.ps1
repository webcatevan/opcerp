$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $MyInvocation.MyCommand.Path)
docker compose up -d
Write-Host "OPCERP 已启动 → http://localhost"
