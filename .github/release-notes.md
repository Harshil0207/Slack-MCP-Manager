# Multi-Workspace Slack MCP Manager v1.0.2

Now fully standalone: install, launch, and connect your own Slack app. No Docker, PostgreSQL or Redis required.

## What's new
- **Built-in database.** Data is stored in a local SQLite file in your user profile.
- **In-app Slack setup.** On first launch the app asks for your Slack **Client ID** and **Client Secret** (change them later under **File → Slack Settings…**). The secret is encrypted with your system keychain and never leaves your computer.
- **Slack sign-in works without hosting anything.** Slack requires an HTTPS redirect URL; the app handles `https://localhost:4000/api/slack/oauth/callback` internally.

## Downloads

| Platform | Architecture | File |
|---|---|---|
| Windows 10 / 11 | x64 | `Slack-MCP-Manager-Setup-1.0.2-win-x64.exe` (installer) or `Slack-MCP-Manager-Portable-1.0.2-win-x64.exe` |
| macOS | Apple Silicon (M1 and newer) | `Slack-MCP-Manager-1.0.2-mac-arm64.dmg` |
| macOS | Intel | `Slack-MCP-Manager-1.0.2-mac-x64.dmg` |
| Linux (any distro) | x64 / ARM64 | `Slack-MCP-Manager-1.0.2-linux-x64.AppImage` / `-linux-arm64.AppImage` |
| Debian / Ubuntu | x64 / ARM64 | `.deb` |
| Fedora / RHEL / openSUSE | x64 / ARM64 | `.rpm` |

"Source code" archives are not installers.

## Requirements
- A Slack app of your own (https://api.slack.com/apps). In **OAuth & Permissions → Redirect URLs** add exactly `https://localhost:4000/api/slack/oauth/callback`, plus bot scopes `channels:read, groups:read, channels:history, groups:history, chat:write, users:read, team:read` and user scope `search:read`.

## Installing
- **Windows:** use a release with a valid publisher signature. In the EXE's Properties, open **Digital Signatures**, select the publisher and check **Details** before opening the file.
- **macOS:** choose a Developer ID–signed and notarized release for your processor, open the `.dmg` and drag the app to **Applications**. This older release predates notarization.
- **Linux:** `chmod +x` the AppImage and run it, or install the `.deb` / `.rpm`.

Report problems at https://github.com/Harshil0207/Slack-MCP-Manager/issues
