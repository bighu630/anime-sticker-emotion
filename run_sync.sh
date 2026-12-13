#!/usr/bin/env bash
# 每日同步 node3 tgbot 收集的新表情包
set -uo pipefail
cd /home/ubuntu/sticker-emotion-project
LOG=logs/sync_tg.log
{
  echo "==== $(date -Is) ===="
  .venv/bin/python sync_tg.py 2>&1
} >> "$LOG" 2>&1
# 只保留最近 500 行
tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
