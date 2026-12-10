# Going live: what you need

## 1. API keys / credentials — who needs what

| Who | What | Required? |
|---|---|---|
| **End users** | Their own Slack app **Client ID** + **Client Secret** (https://api.slack.com/apps), entered in the app on first launch | Yes, per user |
| **You (publisher)** | A GitHub account with push access to the repo (builds and hosts the installers for free) | Yes |
| **You (publisher)** | **No Slack key, no database, no Redis, no server.** Never put your own Slack secret in the app | — |
| You, optional | Apple Developer ID certificate (US$99/yr) for notarized macOS builds | Removes the macOS "unidentified developer" warning |
| You, optional | Windows code-signing certificate (OV/EV or Azure Trusted Signing) | Removes the SmartScreen warning |

Security keys (JWT, encryption) are generated automatically on each user's machine at first launch.

## 2. What each user does (once)

1. Install the app and launch it.
2. Create a Slack app at https://api.slack.com/apps (From scratch).
3. **OAuth & Permissions → Redirect URLs:** add exactly `https://localhost:4000/api/slack/oauth/callback`
   (Slack requires HTTPS. The app intercepts this redirect internally, so nothing has to be hosted and no certificate is needed.)
4. Add bot scopes `channels:read, groups:read, channels:history, groups:history, chat:write, users:read, team:read` and user scope `search:read`.
5. Paste Client ID + Client Secret into the app's setup window. Register an account, click **Add Workspace**.

## 3. Publishing a release

Set the desktop package version and update the npm lockfile together. Push the
reviewed commit to main, wait for its desktop workflow to pass, then tag that commit.
For example, with the desktop package at version 1.0.3:

```bash
git tag v1.0.3
git push origin v1.0.3
```

The tag runs native builds for Windows x64, macOS Intel and Apple Silicon, and
Linux x64 and ARM64. The workflow publishes the GitHub Release automatically
after all builds, tests, and package checks pass. The release includes the NSIS
installer and portable EXE, both DMGs, and both architectures of the AppImage,
DEB, and RPM, plus a SHA-256 checksum manifest. Workflow artifacts are also
available on pull requests and main builds.

Downloads are available at https://github.com/Harshil0207/Slack-MCP-Manager/releases.

## 4. Optional: remove the security warnings (code signing)

Add these as GitHub repository **Secrets**, then electron-builder signs automatically in CI:
- macOS: `CSC_LINK` (base64 .p12 Developer ID cert), `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`
  (and set `"identity": null` → remove it, add `"notarize": true` in `apps/desktop/package.json` → `build.mac`).
- Windows: `WIN_CSC_LINK` (base64 .pfx), `WIN_CSC_KEY_PASSWORD`.
Unsigned apps work; users just click through the warning once.
