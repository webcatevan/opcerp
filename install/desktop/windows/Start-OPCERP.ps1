# 启动 OPCERP（调用 Docker 编排并打开浏览器）
$ErrorActionPreference = "Stop"

$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
# Prefer installed tree; fall back to repo checkout
$Candidates = @(
  (Join-Path $Here "..\..\..\install\docker"),
  (Join-Path $env:LOCALAPPDATA "OPCERP\install\docker"),
  (Join-Path $Here "..\..\docker")
)

$DockerDir = $null
foreach ($c in $Candidates) {
  $resolved = Resolve-Path $c -ErrorAction SilentlyContinue
  if ($resolved -and (Test-Path (Join-Path $resolved "docker-compose.yml"))) {
    $DockerDir = $resolved.Path
    break
  }
}

if (-not $DockerDir) {
  Write-Error "找不到 install\docker\docker-compose.yml"
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Error "未检测到 Docker。请安装并启动 Docker Desktop 后重试。"
}

Write-Host "编排目录: $DockerDir"
Set-Location $DockerDir

if (-not (Test-Path ".env")) {
  Write-Host "首次启动，生成 .env …"
  & (Join-Path $DockerDir "install.ps1")
} else {
  New-Item -ItemType Directory -Force -Path (Join-Path $DockerDir "..\..\uploads") | Out-Null
  docker compose up -d --build
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host "等待服务就绪…"
$ok = $false
for ($i = 0; $i -lt 90; $i++) {
  try {
    $r = Invoke-WebRequest -Uri "http://localhost:8000/health" -UseBasicParsing -TimeoutSec 3
    if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 300) { $ok = $true; break }
  } catch {
    Start-Sleep -Seconds 2
  }
}

Start-Process "http://localhost"
if ($ok) {
  Write-Host "OPCERP 已启动。"
} else {
  Write-Host "健康检查未完成，已尝试打开页面。请稍后刷新。"
}
