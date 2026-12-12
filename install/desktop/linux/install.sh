#!/usr/bin/env bash
# OPCERP 桌面安装（Linux）
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
INSTALL_DIR="${HOME}/.local/share/OPCERP"
BIN_DIR="${HOME}/.local/bin"
DESKTOP_DIR="${HOME}/.local/share/applications"
DOCKER_DIR="${INSTALL_DIR}/install/docker"

echo "========================================"
echo " OPCERP 桌面安装 (Linux)"
echo "========================================"

if ! command -v docker >/dev/null 2>&1; then
  echo "警告: 未检测到 Docker，请先安装 Docker Engine / Desktop。"
fi

mkdir -p "${INSTALL_DIR}" "${BIN_DIR}" "${DESKTOP_DIR}"
rsync -a --delete \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude '.venv' \
  --exclude 'venv' \
  --exclude 'dist' \
  --exclude '__pycache__' \
  "${REPO_ROOT}/" "${INSTALL_DIR}/"

chmod +x "${INSTALL_DIR}/install/docker/"*.sh || true
chmod +x "${INSTALL_DIR}/install/desktop/linux/"*.sh || true

ln -sfn "${INSTALL_DIR}/install/desktop/linux/start.sh" "${BIN_DIR}/opcerp"

cat > "${DESKTOP_DIR}/opcerp.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=OPCERP
Comment=3D 打印制造 ERP
Exec=${INSTALL_DIR}/install/desktop/linux/start.sh
Terminal=true
Categories=Office;
EOF

if [[ ! -f "${DOCKER_DIR}/.env" && -f "${DOCKER_DIR}/.env.example" ]]; then
  cp "${DOCKER_DIR}/.env.example" "${DOCKER_DIR}/.env"
  SECRET_KEY="$(openssl rand -hex 32 2>/dev/null || python3 -c 'import secrets; print(secrets.token_hex(32))')"
  DB_PASSWORD="$(openssl rand -hex 24 2>/dev/null || python3 -c 'import secrets; print(secrets.token_hex(24))')"
  sed -i "s|^SECRET_KEY=.*|SECRET_KEY=${SECRET_KEY}|" "${DOCKER_DIR}/.env"
  sed -i "s|^DB_PASSWORD=.*|DB_PASSWORD=${DB_PASSWORD}|" "${DOCKER_DIR}/.env"
fi

echo "安装完成。"
echo "启动: opcerp   或  应用菜单中的 OPCERP"
