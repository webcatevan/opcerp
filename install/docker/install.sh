#!/usr/bin/env bash
# OPCERP Docker 一键安装（macOS / Linux）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "========================================"
echo " OPCERP Docker 安装"
echo "========================================"

if ! command -v docker >/dev/null 2>&1; then
  echo "错误：未检测到 Docker。请先安装 Docker Desktop 或 Docker Engine。"
  echo "https://www.docker.com/products/docker-desktop/"
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "错误：需要 Docker Compose v2（docker compose）。"
  exit 1
fi

if [[ ! -f .env ]]; then
  cp .env.example .env
  if command -v openssl >/dev/null 2>&1; then
    SECRET_KEY="$(openssl rand -hex 32)"
    DB_PASSWORD="$(openssl rand -hex 24)"
  else
    SECRET_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(32))')"
    DB_PASSWORD="$(python3 -c 'import secrets; print(secrets.token_hex(24))')"
  fi
  # 写入密钥（覆盖示例空值）
  if grep -q '^SECRET_KEY=' .env; then
    sed -i.bak "s|^SECRET_KEY=.*|SECRET_KEY=${SECRET_KEY}|" .env
  else
    echo "SECRET_KEY=${SECRET_KEY}" >> .env
  fi
  if grep -q '^DB_PASSWORD=' .env; then
    sed -i.bak "s|^DB_PASSWORD=.*|DB_PASSWORD=${DB_PASSWORD}|" .env
  else
    echo "DB_PASSWORD=${DB_PASSWORD}" >> .env
  fi
  rm -f .env.bak
  echo "已生成 .env 并写入随机 SECRET_KEY / DB_PASSWORD"
else
  echo "检测到已有 .env，跳过密钥生成"
fi

mkdir -p ../../uploads

echo "正在构建并启动服务（首次可能需要数分钟）…"
docker compose up -d --build

echo ""
echo "安装完成。"
echo "浏览器访问: http://localhost"
echo "首次打开请创建管理员账号。"
echo ""
echo "常用命令："
echo "  启动: ./start.sh"
echo "  停止: ./stop.sh"
echo "  卸载: ./uninstall.sh"
