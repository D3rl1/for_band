#!/usr/bin/env bash
# ---------------------------------------------------------------
# 停掉本地服务（与 restart.sh 配套）。
#
# 什么时候要跑：跑 mvn test / mvn clean 之前，或需要手动关闭本地服务时。
# 怎么停：**按端口找 PID 杀**（AGENTS.md 的规矩）——杀外层 shell / mvn **不会**连带杀掉
#         它启动的 java 孙进程，端口会一直占着。
#
# ⚠️ Windows / Git Bash 的坑：直接写 `taskkill /F /PID 123` 会被 Git Bash 把 `/F` 当成路径
#    改写成 `F:/`，报"无效参数/选项 - 'F:/'"。所以这里必须带 MSYS_NO_PATHCONV=1。
# ---------------------------------------------------------------
set -uo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PORT="${PORT:-8080}"

cd "$ROOT" || exit 1

PID="$(netstat -ano 2>/dev/null | grep -E "[:.]$PORT[[:space:]]" | grep -i LISTENING | head -1 | awk '{print $NF}')"

if [ -z "$PID" ]; then
  rm -f "$ROOT/target/.app-started" 2>/dev/null || true
  echo "✓ :$PORT 上没有运行中的本地服务。"
  exit 0
fi

echo "停掉占用 $PORT 的进程（PID $PID）…"
powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter 'ProcessId=$PID' | ForEach-Object { '      ' + \$_.Name + '  启动于 ' + \$_.CreationDate }" 2>/dev/null

if ! MSYS_NO_PATHCONV=1 taskkill /F /PID "$PID" >/dev/null 2>&1; then
  echo "  ✗ 杀不掉 PID $PID（可能需要管理员权限）" >&2
  exit 1
fi

for _ in $(seq 1 15); do
  netstat -ano 2>/dev/null | grep -E "[:.]$PORT[[:space:]]" | grep -qi LISTENING || break
  sleep 1
done

if netstat -ano 2>/dev/null | grep -E "[:.]$PORT[[:space:]]" | grep -qi LISTENING; then
  echo "  ✗ 端口 $PORT 仍被占用" >&2
  exit 1
fi

rm -f "$ROOT/target/.app-started" 2>/dev/null || true
echo "✓ 本地服务已停止（端口 $PORT 已释放）。"
