#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then
  echo "Chưa có Node.js. Tải bản LTS tại https://nodejs.org, cài xong rồi mở lại file này."
  open https://nodejs.org
else
  node choi-online.mjs
fi
read -p "Bấm Enter để đóng..."
