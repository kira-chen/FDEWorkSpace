#!/bin/zsh
# 两个单独的入口也使用此脚本。只管理本次启动的 Vite 进程。
emulate -R zsh
export PATH="$PATH:$HOME/.volta/bin:/opt/homebrew/bin:/usr/local/bin"
base_dir="${0:A:h}"
selected=${1:-all}
typeset -a started
failed=0

stop_started() {
  local pid
  for pid in "${started[@]}"; do
    kill -TERM "$pid" 2>/dev/null || true
  done
  for pid in "${started[@]}"; do
    wait "$pid" 2>/dev/null || true
  done
}
trap 'exit 0' INT TERM HUP
trap 'stop_started' EXIT

# 检查标题和前端入口。返回 7 表示没有服务在监听，其他错误不当作可用端口。
check_site() {
  local url="$1" title="$2" html main
  html=$(/usr/bin/curl --noproxy '*' -fs --max-time 2 "$url") || return $?
  [[ "$html" == *"<title>$title</title>"* ]] || return 1
  main=$(/usr/bin/curl --noproxy '*' -fs --max-time 4 "${url}src/main.js") || return 1
  [[ "$main" == *'createApp'* ]]
}

open_site() {
  print -r -- "已就绪  $1"
  if [[ "${FDE_SKIP_BROWSER:-0}" != 1 ]]; then
    /usr/bin/open "$1" || print -r -- "请在浏览器打开上面的地址。"
  fi
}

launch_site() {
  local folder="$1" name="$2" title="$3" port="$4"
  local dir="$base_dir/$folder/frontend" url="http://127.0.0.1:$port/"
  local result pid attempt
  print -r -- "正在检查$name …"
  check_site "$url" "$title"
  result=$?
  if (( result == 0 )); then
    print -r -- "$name 已在运行，直接打开。"
    open_site "$url"
    return 0
  elif (( result != 7 )); then
    print -r -- "端口 $port 已占用或页面无响应。请检查原窗口，未停止任何现有服务。"
    return 1
  fi
  if [[ ! -f "$dir/package.json" || ! -f "$dir/src/main.js" ]]; then
    print -r -- "找不到 $dir，请将启动文件和两个原工程放在同一目录。"
    return 1
  fi
  if ! command -v node >/dev/null; then
    print -r -- '未找到 Node.js。请安装 Node.js 24 后重新双击。'
    return 1
  fi
  if [[ ! -d "$dir/node_modules" ]]; then
    print -r -- '首次使用需要联网安装此工程的依赖，请稍候。'
    (cd -- "$dir" && npm ci --ignore-scripts --no-audit --no-fund) || return 1
  fi
  if [[ ! -f "$dir/node_modules/vite/bin/vite.js" ]]; then
    print -r -- "依赖不完整，请按《参考工程说明》修复 $folder 的依赖。"
    return 1
  fi

  print -r -- "正在启动$name …"
  (cd -- "$dir" && exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port "$port" --strictPort --clearScreen false) </dev/null &
  pid=$!
  started+=("$pid")
  for attempt in {1..100}; do
    if check_site "$url" "$title"; then
      open_site "$url"
      return 0
    fi
    kill -0 "$pid" 2>/dev/null || break
    sleep 0.25
  done
  print -r -- "$name 未能正常启动，请检查上面的提示。"
  kill -TERM "$pid" 2>/dev/null || true
  wait "$pid" 2>/dev/null || true
  started[-1]=()
  return 1
}

if [[ "$selected" == all || "$selected" == fde ]]; then
  launch_site FDEWorkSpace 'FDE 原型' 'FDE 场景交付管理' 5187 || failed=1
fi
if [[ "$selected" == all || "$selected" == iworker ]]; then
  launch_site iWorker-Console '数字员工平台' '你的iWorker · 越用越懂你' 5188 || failed=1
fi

if (( ${#started} )); then
  print -r -- '使用期间请保留此窗口。按 Control + C 停止本次启动的服务。'
  wait
elif (( !failed )); then
  print -r -- '已复用原服务，可以关闭这个新窗口。'
fi
exit "$failed"
