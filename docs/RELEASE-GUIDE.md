# Going live: what you need

## 1. API keys / credentials — who needs what

| Who | What | Required? |
|---|---|---|
| **End users** | Their own Slack app **Client ID** + **Client Secret** (https://api.slack.com/apps), entered in the app on first launch | Yes, per user |
| **You (publisher)** | A GitHub account with push access to the repo (builds and hosts the installers for free) | Yes |
| **You (publisher)** | **No Slack key, no database, no Redis, no server.** Never put your own Slack secret in the app | — |
| macOS publisher | Apple Developer Program membership, a Developer ID Application signing identity and notarization credentials | Required for tagged macOS releases |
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
Use a new version for the signed installers. After committing the version change:

```bash
version=$(node -p 'require("./apps/desktop/package.json").version')
git tag "v$version"
git push origin "v$version"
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
enrolling. Individual publishers located in India are currently outside the Microsoft
Public Trust program. For a personal publisher name, select a publicly trusted
individual code-signing certificate with a hardware-backed signing service that
supports GitHub Actions. The chosen service needs its own signing integration.
[Microsoft eligibility](https://learn.microsoft.com/azure/artifact-signing/quickstart#prerequisites) · [Individual Windows code signing](https://www.ssl.com/products/software-integrity/code-signing/iv/)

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
or failed verification blocks publication. CI installs the Setup EXE on its
disposable Windows runner, checks the installed app, uninstaller, EXEs, DLLs and
native Node modules, then launches the installed app to test the database engine.
Valid timestamped vendor signatures on bundled libraries are preserved.
Branch and PR builds can run unsigned.

For a downloaded EXE, use **Properties → Digital Signatures → Details** to check
Windows' validation and the publisher. Version 1.0.6 was distributed unsigned.
New signed downloads can still receive SmartScreen reputation warnings. [Microsoft SmartScreen guidance](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation)

## 5. macOS release signing and notarization

1. Enroll in the Apple Developer Program. In **Certificates, Identifiers & Profiles**,
   create a **Developer ID Application** certificate using a certificate signing
   request from your Mac. Import the issued certificate into the keychain that
   holds the matching private key. [Apple Developer ID certificates](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/)
2. In Keychain Access, under **My Certificates**, export the identity and its
   private key as a password-protected `.p12`. In GitHub **Settings → Secrets and
   variables → Actions**, save its base64 encoding as the secret
   `MAC_CERTIFICATE_P12_BASE64` and its export password as `MAC_CERTIFICATE_PASSWORD`.
   On a Mac, `base64 -i DeveloperID.p12 | pbcopy` copies the encoding for pasting
   directly into the GitHub secret.
3. Store the Apple Account email as the secret `APPLE_ID`, an app-specific password
   as the secret `APPLE_APP_SPECIFIC_PASSWORD`, and the 10-character developer
   Team ID as the Actions **variable** `APPLE_TEAM_ID`. Protect the release tags
   and limit who can change the workflow. [Apple app-specific passwords](https://support.apple.com/en-us/102654)
4. Tag the new version once Windows signing is also configured. Each Mac runner
   signs the app and DMG and submits the final DMG to Apple. CI requires an
   accepted notarization result, staples and validates the ticket, checks the
   publisher and Gatekeeper assessment of the DMG and copied app, and launches
   that app to test its bundled native database engine. Checksums cover the
   final stapled files. [Apple distribution guide](https://developer.apple.com/documentation/xcode/packaging-mac-software-for-distribution)

## 6. Installing the desktop release

Use the hosted dashboard while signed installers are pending. The v1.0.6
release predates the signing checks.

- **macOS.** For a signed release, choose `mac-arm64.dmg` for Apple silicon or
  `mac-x64.dmg` for an Intel Mac, open it in Finder, and drag the app to
  **Applications**. Keep Gatekeeper enabled. If macOS reports the app is damaged,
  discard that download and compare a fresh copy’s `shasum -a 256` digest with
  the release’s `SHA256SUMS.txt`. If it matches and the block persists, report
  the version, architecture, and exact alert. [Apple installation guidance](https://support.apple.com/en-us/102445)
- **Windows.** Choose the `Setup` EXE to install. Check the publisher and
  signature in **Properties → Digital Signatures → Details**. Keep Defender,
  SmartScreen and Smart App Control enabled. If a component is blocked, report
  the filename from **Windows Security → Protection history** and the release version.
