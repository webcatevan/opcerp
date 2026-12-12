#!/usr/bin/env python3
"""
OPCERP 桌面启动器

依赖本机 Docker Desktop / Docker Engine，调用 install/docker 编排启动服务，
并打开浏览器。可被 PyInstaller 打成 OPCERP.exe / OPCERP.app 入口。
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

APP_NAME = "OPCERP"
DEFAULT_URL = os.environ.get("OPCERP_URL", "http://localhost")
HEALTH_URL = os.environ.get("OPCERP_HEALTH_URL", "http://localhost:8000/health")
WAIT_SECONDS = int(os.environ.get("OPCERP_WAIT_SECONDS", "180"))


def _resource_root() -> Path:
    """开发态：仓库 install/desktop/launcher；打包态：可执行文件旁。"""
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def find_docker_dir(start: Path) -> Path | None:
    """向上查找 install/docker（含 docker-compose.yml）。"""
    candidates = [
        start / "docker",
        start / "install" / "docker",
        start.parent / "docker",
        start.parent.parent / "docker",
        start.parent.parent / "install" / "docker",
    ]
    # 再向上最多 6 层
    cur = start
    for _ in range(6):
        candidates.append(cur / "install" / "docker")
        candidates.append(cur / "docker")
        cur = cur.parent

    for path in candidates:
        if (path / "docker-compose.yml").is_file():
            return path.resolve()
    return None


def ensure_docker() -> None:
    if shutil.which("docker") is None:
        raise SystemExit(
            f"未检测到 Docker。\n"
            f"请先安装 Docker Desktop：https://www.docker.com/products/docker-desktop/\n"
            f"安装并启动后再打开 {APP_NAME}。"
        )
    try:
        subprocess.run(
            ["docker", "compose", "version"],
            check=True,
            capture_output=True,
            text=True,
        )
    except (subprocess.CalledProcessError, FileNotFoundError) as exc:
        raise SystemExit("需要 Docker Compose v2（docker compose）。") from exc


def ensure_env(docker_dir: Path) -> None:
    env_path = docker_dir / ".env"
    example = docker_dir / ".env.example"
    if env_path.exists() or not example.exists():
        return
    import secrets

    text = example.read_text(encoding="utf-8")
    secret = secrets.token_hex(32)
    password = secrets.token_hex(24)
    lines = []
    for line in text.splitlines():
        if line.startswith("SECRET_KEY="):
            lines.append(f"SECRET_KEY={secret}")
        elif line.startswith("DB_PASSWORD="):
            lines.append(f"DB_PASSWORD={password}")
        else:
            lines.append(line)
    env_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("已自动生成 install/docker/.env")


def compose_up(docker_dir: Path) -> None:
    print(f"正在启动 {APP_NAME}（Docker）…")
    subprocess.run(
        ["docker", "compose", "up", "-d", "--build"],
        cwd=str(docker_dir),
        check=True,
    )


def wait_healthy() -> bool:
    print(f"等待服务就绪（最多 {WAIT_SECONDS}s）…")
    deadline = time.time() + WAIT_SECONDS
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(HEALTH_URL, timeout=3) as resp:
                if 200 <= resp.status < 300:
                    return True
        except (urllib.error.URLError, TimeoutError, OSError):
            pass
        time.sleep(2)
    return False


def main() -> int:
    print(f"======== {APP_NAME} 桌面启动器 ========")
    ensure_docker()
    root = _resource_root()
    docker_dir = find_docker_dir(root)
    if not docker_dir:
        raise SystemExit(
            "找不到 install/docker/docker-compose.yml。\n"
            "请从完整 OPCERP 安装目录启动，或设置工作目录。"
        )
    print(f"编排目录: {docker_dir}")
    ensure_env(docker_dir)
    (docker_dir.parent.parent / "uploads").mkdir(parents=True, exist_ok=True)

    try:
        compose_up(docker_dir)
    except subprocess.CalledProcessError:
        print("启动失败，请确认 Docker Desktop 已运行，并查看 docker compose 日志。")
        return 1

    if wait_healthy():
        print(f"服务已就绪，打开浏览器：{DEFAULT_URL}")
    else:
        print("健康检查超时，仍尝试打开前端页面。")
    webbrowser.open(DEFAULT_URL)
    print("启动器可关闭；服务在 Docker 中继续运行。")
    print("停止服务：在 install/docker 执行 stop 脚本，或 docker compose stop")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        raise SystemExit(130)
