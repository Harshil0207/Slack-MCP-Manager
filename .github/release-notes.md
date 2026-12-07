# Multi-Workspace Slack MCP Manager v1.0.1

Stability release: the desktop app now installs and starts on Windows, macOS and Linux. It fixes the startup crash (`spawn ... ENOENT`) that affected v1.0.0.

## What's fixed
- The installed app now ships its own backend and dashboard instead of looking for a source folder.
- Startup problems show a clear message instead of a crash.
- If PostgreSQL or Redis isn't running, the app offers a **Start with Docker** button.
- Each install generates its own private security keys.
- Database engines are bundled for Windows, macOS (Intel and Apple Silicon) and Linux (x64 and ARM64).

## Downloads

| Platform | Architecture | File |
|---|---|---|
| Windows 10 / 11 | x64 | `Slack-MCP-Manager-Setup-1.0.1-win-x64.exe` (installer) or `Slack-MCP-Manager-Portable-1.0.1-win-x64.exe` |
| macOS | Apple Silicon (M1 and newer) | `Slack-MCP-Manager-1.0.1-mac-arm64.dmg` or `.zip` |
| macOS | Intel | `Slack-MCP-Manager-1.0.1-mac-x64.dmg` or `.zip` |
| Linux (any distro) | x64 / ARM64 | `Slack-MCP-Manager-1.0.1-linux-x64.AppImage` / `-linux-arm64.AppImage` |
| Debian / Ubuntu | x64 / ARM64 | `.deb` |
| Fedora / RHEL / openSUSE | x64 / ARM64 | `.rpm` |

"Source code" archives are not installers.

## Requirements
- **Docker Desktop** (or your own PostgreSQL 16 and Redis 7 servers). The app can start the database for you through Docker.
- A Slack app's client ID and secret, entered in the app's `config.env` file.

## Installing
- **Windows:** run the installer. If SmartScreen appears, choose **More info → Run anyway** (the app is not code-signed yet).
- **macOS:** open the `.dmg` and drag the app to **Applications**. The app is not signed, so the first time, right-click it and choose **Open**.
- **Linux:** `chmod +x` the AppImage and run it, or install the `.deb` / `.rpm`.

Report problems at https://github.com/Harshil0207/Slack-MCP-Manager/issues
