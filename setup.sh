#!/usr/bin/env bash
# Installs the tools in this repository. Safe to run again.
# Usage: ./setup.sh            installs everything
#        ./setup.sh remotion chatterbox   installs only those
# Needs git, make, uv, Node.js 22+ and FFmpeg.
set -euo pipefail
cd "$(dirname "$0")"

all=(openmontage chatterbox manimgl slack-gif gsap remotion)
[ "$#" -gt 0 ] || set -- "${all[@]}"
for tool in "$@"; do
  if [[ " ${all[*]} " != *" $tool "* ]]; then
    echo "Unknown tool: $tool. Choose from: ${all[*]}" >&2
    exit 2
  fi
done
wants() { [[ " $chosen " == *" $1 "* ]]; }
chosen="$*"

if wants openmontage; then git submodule update --init tools/OpenMontage; fi
if wants chatterbox; then git submodule update --init tools/chatterbox; fi

# manimgl compiles against Pango's headers.
if wants manimgl && ! pkg-config --exists pangocairo 2>/dev/null; then
  if [ "$(id -u)" -eq 0 ] && command -v apt-get >/dev/null; then
    { apt-get update && apt-get install -y --no-install-recommends libpango1.0-dev pkg-config; } > pango-setup.log 2>&1 ||
      echo "Pango install failed: see pango-setup.log"
  else
    echo "manimgl needs Pango's headers (Ubuntu: sudo apt install libpango1.0-dev pkg-config; Mac: brew install pango pkg-config)."
  fi
fi

names=()
pids=()
start() {
  "$1" > "$1-setup.log" 2>&1 &
  names+=("$1")
  pids+=("$!")
}

# Usage: python_env <folder> <uv pip install arguments>
python_env() {
  local dir=$1
  shift
  [ -x "$dir/.venv/bin/python" ] || uv venv --seed --python 3.11 "$dir/.venv" || return
  uv pip install --python "$dir/.venv/bin/python" "$@"
}

# npm_config_save=false keeps npm from rewriting the submodule's package-lock.json.
openmontage() { npm_config_save=false make -C tools/OpenMontage setup; }
chatterbox() { python_env tools/chatterbox -e tools/chatterbox; }
manimgl() { python_env tools/manimgl -r tools/manimgl/requirements.txt; }
slack-gif() { python_env . -r .claude/skills/slack-gif-creator/requirements.txt; }
gsap() { npm ci; }
remotion() { npm --prefix my-video ci; }

for tool in "$@"; do
  start "$tool"
done

status=0
for i in "${!pids[@]}"; do
  if wait "${pids[$i]}"; then
    echo "${names[$i]}: installed"
  else
    echo "${names[$i]}: failed, see ${names[$i]}-setup.log"
    status=1
  fi
done
exit "$status"
