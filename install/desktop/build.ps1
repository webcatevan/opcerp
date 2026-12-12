# 构建 Windows 桌面交付包
$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Dist = Join-Path $Root "dist\desktop"
$Stage = Join-Path $Dist "opcerp-desktop"
New-Item -ItemType Directory -Force -Path $Dist | Out-Null

Write-Host "[1/2] 可选 PyInstaller…"
$pyi = Get-Command pyinstaller -ErrorAction SilentlyContinue
if ($pyi) {
  Push-Location $Root
  & pyinstaller --noconfirm --clean `
    --distpath (Join-Path $Dist "bin") `
    --workpath (Join-Path $Dist "build") `
    (Join-Path $Root "install\desktop\pyinstaller\opcerp.spec")
  Pop-Location
} else {
  Write-Host "未安装 PyInstaller，跳过。pip install pyinstaller"
}

Write-Host "[2/2] 打包…"
if (Test-Path $Stage) { Remove-Item $Stage -Recurse -Force }
New-Item -ItemType Directory -Force -Path $Stage | Out-Null

$xd = @(".git", "node_modules", ".venv", "venv", "dist", "__pycache__", ".pytest_cache")
$args = @($Root, $Stage, "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/nc", "/ns", "/np")
foreach ($d in $xd) { $args += @("/XD", $d) }
& robocopy @args | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy failed: $LASTEXITCODE" }

$exe = Join-Path $Dist "bin\OPCERP.exe"
if (Test-Path $exe) {
  $binDir = Join-Path $Stage "install\desktop\bin"
  New-Item -ItemType Directory -Force -Path $binDir | Out-Null
  Copy-Item $exe $binDir
}

$stamp = Get-Date -Format "yyyyMMdd"
$zip = Join-Path $Dist "opcerp-desktop-$stamp.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Compress-Archive -Path $Stage -DestinationPath $zip -Force
Write-Host "桌面包: $zip"
Write-Host "客户解压后运行: install\desktop\windows\Install-OPCERP.ps1"
