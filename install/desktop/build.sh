#!/usr/bin/env bash
# 构建桌面启动器可执行文件（可选）+ 打包客户 zip
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DIST="${ROOT}/dist/desktop"
mkdir -p "${DIST}"

echo "[1/2] 可选：用 PyInstaller 构建启动器…"
if command -v pyinstaller >/dev/null 2>&1 || python3 -m PyInstaller --help >/dev/null 2>&1; then
  cd "${ROOT}"
  python3 -m PyInstaller --noconfirm --clean \
    --distpath "${DIST}/bin" \
    --workpath "${DIST}/build" \
    "${ROOT}/install/desktop/pyinstaller/opcerp.spec" || \
  pyinstaller --noconfirm --clean \
    --distpath "${DIST}/bin" \
    --workpath "${DIST}/build" \
    "${ROOT}/install/desktop/pyinstaller/opcerp.spec"
  echo "启动器输出: ${DIST}/bin/OPCERP"
else
  echo "未安装 PyInstaller，跳过 EXE 构建。可执行: pip install pyinstaller"
fi

echo "[2/2] 打包桌面安装目录…"
STAGE="${DIST}/opcerp-desktop"
rm -rf "${STAGE}"
mkdir -p "${STAGE}"
rsync -a \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude '.venv' \
  --exclude 'venv' \
  --exclude 'dist' \
  --exclude '__pycache__' \
  --exclude '.pytest_cache' \
  "${ROOT}/" "${STAGE}/"

# 放入构建出的启动器（若有）
if [[ -f "${DIST}/bin/OPCERP" ]]; then
  mkdir -p "${STAGE}/install/desktop/bin"
  cp "${DIST}/bin/OPCERP" "${STAGE}/install/desktop/bin/"
elif [[ -f "${DIST}/bin/OPCERP.exe" ]]; then
  mkdir -p "${STAGE}/install/desktop/bin"
  cp "${DIST}/bin/OPCERP.exe" "${STAGE}/install/desktop/bin/"
fi

ARCHIVE="${DIST}/opcerp-desktop-$(date +%Y%m%d).zip"
rm -f "${ARCHIVE}"
(
  cd "${DIST}"
  zip -qr "$(basename "${ARCHIVE}")" "opcerp-desktop"
)
echo "桌面包: ${ARCHIVE}"
echo "客户解压后："
echo "  Windows: 运行 install\\desktop\\windows\\Install-OPCERP.ps1"
echo "  macOS:   运行 install/desktop/macos/install.sh"
echo "  Linux:   运行 install/desktop/linux/install.sh"
