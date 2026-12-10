# Going live: what you need

## 1. API keys / credentials — who needs what

| Who | What | Required? |
|---|---|---|
| **End users** | Their own Slack app **Client ID** + **Client Secret** (https://api.slack.com/apps), entered in the app on first launch | Yes, per user |
| **You (publisher)** | A GitHub account with push access to the repo (builds and hosts the installers for free) | Yes |
| **You (publisher)** | **No Slack key, no database, no Redis, no server.** Never put your own Slack secret in the app | — |
| You, optional | Apple Developer ID certificate (US$99/yr) for notarized macOS builds | Removes the macOS "unidentified developer" warning |
| Windows publisher | Identity-validated, publicly trusted code-signing certificate | Required for tagged Windows releases |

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
For example, with the desktop package at version 1.0.6:

```bash
git tag v1.0.6
git push origin v1.0.6
```

The tag runs native builds for Windows x64, macOS Intel and Apple Silicon, and
Linux x64 and ARM64. The workflow publishes the GitHub Release automatically
after all builds, tests, and package checks pass. The release includes the NSIS
installer and portable EXE, both DMGs, and both architectures of the AppImage,
DEB, and RPM, plus a SHA-256 checksum manifest. Workflow artifacts are also
available on pull requests and main builds.

Downloads are available at https://github.com/Harshil0207/Slack-MCP-Manager/releases.

## 4. Windows release signing

This workflow uses Microsoft Artifact Signing. The publisher must complete identity
validation and create a production **Public Trust** certificate profile. Check
Microsoft's eligibility requirements for your country and publisher type before
enrolling. Another public-distribution option is a CA-issued OV or EV code-signing
certificate with a hardware-protected key. That option requires the CA's signing
integration in place of the Microsoft signing hook. [Microsoft signing options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options)

Grant the release service principal the **Artifact Signing Certificate Profile
Signer** role on the specific certificate profile. Protect the release tags and
restrict repository write access to trusted maintainers. In GitHub's Actions
settings configure the following values. [Microsoft setup guide](https://learn.microsoft.com/azure/artifact-signing/quickstart)

| GitHub setting | Value |
|---|---|
| Variable `WINDOWS_SIGNING_TENANT_ID` | Microsoft Entra tenant ID |
| Variable `WINDOWS_SIGNING_CLIENT_ID` | Service principal's application ID |
| Secret `WINDOWS_SIGNING_CLIENT_SECRET` | Service principal's client secret |
| Variable `WINDOWS_SIGNING_ENDPOINT` | Signing account's regional HTTPS endpoint |
| Variable `WINDOWS_SIGNING_ACCOUNT` | Artifact Signing account name |
| Variable `WINDOWS_SIGNING_PROFILE` | Public Trust certificate profile name |
| Variable `WINDOWS_SIGNING_SUBJECT` | Full verified publisher subject DN, in the format returned by Windows `SignerCertificate.Subject` |

Use a new version and matching tag for the first signed release. Electron Builder
signs the app and uninstaller before packaging, then signs both the Setup and
Portable EXEs. Signing uses SHA-256 and an RFC 3161 timestamp. The tagged Windows
job checks the embedded signature, trusted chain, publisher subject and timestamp
before uploading the artifacts used for release checksums. A missing credential
or failed verification blocks publication. Branch and PR builds can run unsigned.

For a downloaded EXE, use **Properties → Digital Signatures → Details** to check
Windows' validation and the publisher. Version 1.0.6 was distributed unsigned.
New signed downloads can still receive SmartScreen reputation warnings. [Microsoft SmartScreen guidance](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)

## 5. Optional macOS signing

For Developer ID signing and notarization, configure the macOS packaging job with
`CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and
`APPLE_TEAM_ID`, and enable signing and notarization in the macOS build configuration.
