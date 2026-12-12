#!/usr/bin/env bash
# OPCERP 桌面安装（macOS）
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
INSTALL_DIR="${HOME}/Applications/OPCERP"
DOCKER_DIR="${INSTALL_DIR}/install/docker"

echo "========================================"
echo " OPCERP 桌面安装 (macOS)"
echo "========================================"
echo "安装目录: ${INSTALL_DIR}"

if ! command -v docker >/dev/null 2>&1; then
  echo "警告: 未检测到 Docker Desktop，请先安装："
  echo "https://www.docker.com/products/docker-desktop/"
fi

mkdir -p "${INSTALL_DIR}"
rsync -a --delete \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude '.venv' \
  --exclude 'venv' \
  --exclude 'dist' \
  --exclude '__pycache__' \
  --exclude '.pytest_cache' \
  "${REPO_ROOT}/" "${INSTALL_DIR}/"

mkdir -p "${HOME}/Desktop"
LAUNCHER="${INSTALL_DIR}/install/desktop/macos/start.sh"
chmod +x "${INSTALL_DIR}/install/docker/"*.sh || true
chmod +x "${INSTALL_DIR}/install/desktop/macos/"*.sh || true

cat > "${HOME}/Desktop/启动 OPCERP.command" <<EOF
#!/bin/bash
exec "${LAUNCHER}"
EOF
chmod +x "${HOME}/Desktop/启动 OPCERP.command"

if [[ ! -f "${DOCKER_DIR}/.env" && -f "${DOCKER_DIR}/.env.example" ]]; then
  cp "${DOCKER_DIR}/.env.example" "${DOCKER_DIR}/.env"
  SECRET_KEY="$(openssl rand -hex 32 2>/dev/null || python3 -c 'import secrets; print(secrets.token_hex(32))')"
  DB_PASSWORD="$(openssl rand -hex 24 2>/dev/null || python3 -c 'import secrets; print(secrets.token_hex(24))')"
  sed -i.bak "s|^SECRET_KEY=.*|SECRET_KEY=${SECRET_KEY}|" "${DOCKER_DIR}/.env"
  sed -i.bak "s|^DB_PASSWORD=.*|DB_PASSWORD=${DB_PASSWORD}|" "${DOCKER_DIR}/.env"
  rm -f "${DOCKER_DIR}/.env.bak"
fi

echo ""
echo "安装完成。桌面已生成「启动 OPCERP.command」"
echo "请确认 Docker Desktop 已运行后双击启动。"
