#!/usr/bin/env bash
# 停止并删除容器；默认保留数据卷。加 --purge 会删除数据库数据。
set -euo pipefail
cd "$(dirname "$0")"

PURGE=0
if [[ "${1:-}" == "--purge" ]]; then
  PURGE=1
fi

echo "正在停止 OPCERP 容器…"
docker compose down

if [[ "$PURGE" -eq 1 ]]; then
  echo "正在删除数据卷（不可恢复）…"
  docker volume rm opcerp_pgdata opcerp_config 2>/dev/null || true
  echo "已卸载并清空数据。"
else
  echo "已卸载容器。数据卷仍保留（opcerp_pgdata / opcerp_config）。"
  echo "若要清空数据，请执行: ./uninstall.sh --purge"
fi
