#!/usr/bin/env zsh
# Installs or refreshes the macOS launchd agent for bot/index.mjs.
set -euo pipefail

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_DIR="$HOME/Library/Application Support/RetroPortingToolkitDiscordAgent"
PLIST="$HOME/Library/LaunchAgents/com.retroportingtoolkit.discord-agent.plist"
NODE_BIN="$(command -v node)"

mkdir -p "$APP_DIR/logs"

cat > "$APP_DIR/run.zsh" <<EOF
#!/usr/bin/env zsh
set -euo pipefail
export DEVELOPER_DIR="/Library/Developer/CommandLineTools"
export PATH="$(dirname "$NODE_BIN"):$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"
[[ -f "$APP_DIR/config.env" ]] && source "$APP_DIR/config.env"
export DISCORD_BOT_TOKEN="\$(security find-generic-password -s retroportingtoolkit-discord-bot -w)"
export WIKI_BRIDGE_SECRET="\$(security find-generic-password -s retroportingtoolkit-wiki-bridge -w 2>/dev/null || echo "\$DISCORD_BOT_TOKEN")"
cd "$REPO_DIR"
exec "$NODE_BIN" "$REPO_DIR/bot/index.mjs"
EOF
chmod +x "$APP_DIR/run.zsh"

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.retroportingtoolkit.discord-agent</string>
  <key>ProgramArguments</key><array><string>$APP_DIR/run.zsh</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$APP_DIR/logs/stdout.log</string>
  <key>StandardErrorPath</key><string>$APP_DIR/logs/stderr.log</string>
</dict>
</plist>
EOF

echo "Installed $PLIST -> $REPO_DIR/bot/index.mjs"
echo "Load/restart with: launchctl kickstart -k gui/\$(id -u)/com.retroportingtoolkit.discord-agent"
