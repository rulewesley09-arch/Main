#!/usr/bin/env bash
# Install the larger tools from their own public sources, at tested versions.
# Usage: install.sh <tool>...   tools: hyperframes remotion manimgl chatterbox openmontage slack-gif
# They go in ~/video-tools, or $VIDEO_TOOLS_DIR. Safe to run again.
set -euo pipefail

skill=$(cd "$(dirname "$0")/.." && pwd)
home=${VIDEO_TOOLS_DIR:-$HOME/video-tools}
all="hyperframes remotion manimgl chatterbox openmontage slack-gif"

[ "$#" -gt 0 ] || { echo "Name the tools to install: $all" >&2; exit 2; }
for tool in "$@"; do
  [[ " $all " == *" $tool "* ]] || { echo "Unknown tool: $tool. Choose from: $all" >&2; exit 2; }
done
mkdir -p "$home"
cd "$home"

checkout() { # <folder> <url> <commit>
  if [ ! -d "$1/.git" ]; then git clone -q "$2" "$1"; git -C "$1" checkout -q "$3"; fi
}

python_env() { # <folder> <uv pip install arguments>
  local dir=$1
  shift
  mkdir -p "$dir"
  [ -x "$dir/.venv/bin/python" ] || uv venv --seed --python 3.11 "$dir/.venv"
  uv pip install --python "$dir/.venv/bin/python" "$@"
}

install_hyperframes() {
  if [ ! -d hyperframes-skills ]; then
    rm -rf hyperframes-source
    git clone -q --depth 1 --filter=blob:none --sparse --branch v0.10.82 https://github.com/heygen-com/hyperframes.git hyperframes-source
    git -C hyperframes-source sparse-checkout set skills
    cp -R hyperframes-source/skills hyperframes-skills
    rm -rf hyperframes-source
  fi
}

install_remotion() {
  [ -d remotion-blank/node_modules ] || npx --yes create-video@4.0.552 --yes --blank remotion-blank
}

install_manimgl() {
  if ! pkg-config --exists pangocairo 2>/dev/null; then
    if [ "$(id -u)" -eq 0 ] && command -v apt-get >/dev/null; then
      apt-get update && apt-get install -y --no-install-recommends libpango1.0-dev pkg-config
    else
      echo "If this fails, install Pango first (Ubuntu: sudo apt install libpango1.0-dev pkg-config; Mac: brew install pango pkg-config)."
    fi
  fi
  # manimgl 1.7.2 imports pkg_resources, which newer setuptools removed.
  python_env manimgl manimgl==1.7.2 'setuptools<81'
}

install_chatterbox() {
  checkout chatterbox https://github.com/resemble-ai/chatterbox.git cc812d31d4a9b05452a1b906b086f5417a4cbd4a
  python_env chatterbox -e chatterbox
}

install_openmontage() {
  checkout OpenMontage https://github.com/calesthio/OpenMontage.git cdf36a075870201b164c1d865c00dbf7243c9ac0
  npm_config_save=false make -C OpenMontage setup
}

install_slack-gif() { python_env slack-gif -r "$skill/tools/slack-gif-creator/requirements.txt"; }

pids=()
for tool in "$@"; do
  (set -e; "install_$tool") > "$tool-setup.log" 2>&1 </dev/null &
  pids+=("$!")
done
status=0
i=0
for tool in "$@"; do
  if wait "${pids[$i]}"; then echo "$tool: installed in $home"; else echo "$tool: failed, see $home/$tool-setup.log"; status=1; fi
  i=$((i + 1))
done
exit "$status"
