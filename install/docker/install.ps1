# OPCERP Docker 一键安装（Windows PowerShell）
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

Write-Host "========================================"
Write-Host " OPCERP Docker 安装"
Write-Host "========================================"

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Error "未检测到 Docker。请先安装 Docker Desktop：https://www.docker.com/products/docker-desktop/"
}

docker compose version | Out-Null
if ($LASTEXITCODE -ne 0) {
  Write-Error "需要 Docker Compose v2（docker compose）。"
}

if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  $secret = -join ((1..64) | ForEach-Object { "{0:x}" -f (Get-Random -Max 16) })
  $dbPass = -join ((1..48) | ForEach-Object { "{0:x}" -f (Get-Random -Max 16) })
  try {
    $secret = python -c "import secrets; print(secrets.token_hex(32))"
    $dbPass = python -c "import secrets; print(secrets.token_hex(24))"
  } catch {
    # keep Get-Random fallback
  }
  (Get-Content ".env") `
    -replace '^SECRET_KEY=.*', "SECRET_KEY=$secret" `
    -replace '^DB_PASSWORD=.*', "DB_PASSWORD=$dbPass" |
    Set-Content ".env" -Encoding UTF8
  Write-Host "已生成 .env 并写入随机 SECRET_KEY / DB_PASSWORD"
} else {
  Write-Host "检测到已有 .env，跳过密钥生成"
}

New-Item -ItemType Directory -Force -Path "..\..\uploads" | Out-Null

Write-Host "正在构建并启动服务（首次可能需要数分钟）…"
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ""
Write-Host "安装完成。"
Write-Host "浏览器访问: http://localhost"
Write-Host "首次打开请创建管理员账号。"
Write-Host ""
Write-Host "常用命令："
Write-Host "  启动: .\start.ps1"
Write-Host "  停止: .\stop.ps1"
Write-Host "  卸载: .\uninstall.ps1"
