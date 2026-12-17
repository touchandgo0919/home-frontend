#!/usr/bin/env bash
set -euo pipefail

ZIP_URL="https://home.zhaoyouning.com/bluelock/downloads/BlueLock-macOS-arm64.zip"
TMP_ZIP="$(mktemp /tmp/BlueLock-macOS.XXXXXX.zip)"
TMP_DIR="$(mktemp -d /tmp/BlueLock-extract.XXXXXX)"
trap 'rm -rf "$TMP_ZIP" "$TMP_DIR"' EXIT

echo "==> 正在下载 BlueLock macOS 菜单栏轻量版..."
curl -fsSL "$ZIP_URL" -o "$TMP_ZIP"

echo "==> 停止旧版本（如在运行）..."
pkill -f "/Applications/BlueLock.app/Contents/MacOS/BlueLock" 2>/dev/null || true
sleep 0.5

echo "==> 安装到 /Applications/BlueLock.app ..."
ditto -x -k "$TMP_ZIP" "$TMP_DIR"
rm -rf /Applications/BlueLock.app
mv "$TMP_DIR/BlueLock.app" /Applications/BlueLock.app
xattr -dr com.apple.quarantine /Applications/BlueLock.app 2>/dev/null || true
touch /Applications/BlueLock.app

echo "==> 启动 BlueLock（图标将常驻屏幕右上角菜单栏）..."
open /Applications/BlueLock.app
echo "完成！打开 https://home.zhaoyouning.com/bluelock/ 即可绑定 iPhone 并管理锁屏。"
