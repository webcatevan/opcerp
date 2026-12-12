#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
DOCKER_DIR="$(cd "${SCRIPT_DIR}/../../docker" && pwd)"

if [[ ! -f "${DOCKER_DIR}/docker-compose.yml" ]]; then
  # 安装到 ~/Applications/OPCERP 的情况
  DOCKER_DIR="${HOME}/Applications/OPCERP/install/docker"
fi

if [[ ! -f "${DOCKER_DIR}/docker-compose.yml" ]]; then
  echo "找不到 install/docker/docker-compose.yml"
  exit 1
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "未检测到 Docker Desktop，请先安装并启动。"
  exit 1
fi

cd "${DOCKER_DIR}"
if [[ ! -f .env ]]; then
  ./install.sh
else
  mkdir -p ../../uploads
  docker compose up -d --build
fi

echo "等待服务就绪…"
for _ in $(seq 1 90); do
  if curl -fsS "http://localhost:8000/health" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

open "http://localhost" 2>/dev/null || true
echo "OPCERP 已启动 → http://localhost"
