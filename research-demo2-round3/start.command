#!/bin/zsh
set -eu
cd "${0:A:h}"

for file in serve.py web/server.py web/research.html web/research/app.mjs web/research/work.mjs; do
  if [[ ! -r "$file" ]]; then
    print -u2 "缺少 $file，请将启动脚本保留在完整的 research-demo2-round3 目录内。"
    exit 1
  fi
done

# Finder may start Terminal with a different PATH than an interactive shell.
for python in "${commands[python3]:-}" /opt/homebrew/bin/python3 /usr/local/bin/python3 \
              /Library/Frameworks/Python.framework/Versions/Current/bin/python3 /usr/bin/python3; do
  [[ -x "$python" ]] || continue
  if "$python" -B -c 'import sys, fcntl, http.server; sys.exit(sys.version_info < (3, 10))' 2>/dev/null; then
    exec "$python" -B serve.py --open-browser "$@"
  fi
done
print -u2 '未找到可用的 Python 3.10 或更高版本。请先安装 macOS 版 Python 3，再双击此脚本。'
exit 1
