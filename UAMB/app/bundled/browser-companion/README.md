# Advertpreneur Browser Companion — 0.3.2

Opt-in preview built on the existing Chrome DevTools MCP 1.10.1. Core browser control does not require an extension; the optional Manifest V3 Chrome extension adds native tab groups, per-tab badges, an in-browser popup and pause-on-switch.

## Core behavior
- New agent tabs open in the background. Page IDs identify exact targets, not URLs or tab titles.
- Existing tabs require an explicit owner grant. The agent cannot close an owner-approved pre-existing tab. Revocation also works on agent-created tabs.
- A pointer-transparent Shadow DOM cursor uses Web Animations API; actual input is CDP, not OS mouse/keyboard input. Cursor travel uses a restrained curved visual path, distance-based 170–680ms non-bouncing easing with no decorative click ripple. The cursor stays at its last position when idle and is restored on normal navigation. An amber marker indicates manual control. During owner-controlled navigation the bridge does not reinject the cursor into the new document; the native badge remains and the cursor is restored on release.
- Human pointer/keyboard/wheel gestures between agent input actions pause only that managed tab. The listener sends no key values or coordinates. Browser events during CDP input cannot always be distinguished from physical input; use explicit Take over before sensitive interactions. Pause stops subsequent tool calls, not an already executing action.
- Owner controls are under Browser in the desktop app: refresh, approve, revoke, take over, return to AI, pause all, resume all. The preview toggle is under Settings and requires restarting Web MCP after saving.
- Global resume does not release individual takeover locks. Process restart invalidates existing grants; the owner can reauthorize surviving tabs. No automatic action replay.
- Preview is off by default; legacy mode retains ordinary Chrome DevTools MCP behavior.

## Optional Chrome extension (Linux and Windows)
Enable Browser Companion in Settings, save, and restart only Web MCP. Open **Browser → Install Chrome extension**. The exact user-specific extension folder is displayed. **Copy path** validates and copies the bundled extension, registers the local native host and copies the folder path. **Prepare & open Chrome** also opens Chrome Extensions. Enable Developer mode, click **Load unpacked**, and paste the copied folder. For manual Linux registration, run:
```sh
"/opt/MCP Bridge/resources/node-runtime/node" "/opt/MCP Bridge/resources/app/bundled/browser-companion/register-linux.mjs"
```
For a non-default Chrome user-data directory, append `--user-data-dir /absolute/path/to/user-data`. Load the extension folder printed by registration using Chrome's Extensions page and its supported Load unpacked workflow, with the owner's explicit permission. Pin the extension if desired. On Windows the guided setup registers a per-user native host; administrative privileges are not needed for that step. The extension is supplied unpacked, not distributed through the Chrome Web Store.

The extension uses the debugger permission **only for getTargets**, to match exact native Chrome tab IDs to CDP IDs. It does not attach a debugger, inject content scripts, request website host permissions, read cookies, collect browsing history, or expose arbitrary native commands. Chrome's permission warning is broad and the owner must review it before installation. Native messaging is local and allows only status, per-tab takeover/release, and global pause/resume. Existing approved tabs are not moved; new ungrouped agent tabs are placed in a purple Advertpreneur AI group without switching the active tab.

## Human verification and manual work
If a website requests human verification, use Take over this tab, complete the verification yourself, and choose Return control to AI only when the page is ready. No automatic verification submission, refresh, retry or replay is performed. If a verification loop continues, stop Web MCP and use Chrome manually; restart and explicitly reapprove the tab afterward if necessary. Website verification remains controlled by the website.

## Verification
```sh
npm run check
npm run test:companion:linux
xvfb-run -a node tests/browser-companion-package.mjs
```
The browser suites use disposable profiles and synthetic pages; the packaged-app test runs the Linux bundle with isolated data and production tunnels disabled. The release pipeline verifies Linux browser and packaged-app tests and the Windows native messaging workflow before publishing.

## Limitations
- Managed-tab ownership is scoped to the running MCP session. Reauthorize surviving tabs after reconnect.
- Tab scheduling is fair and bounded, but the underlying MCP remains serialized; distinct authenticated agent identities are not implemented.
- Explicitly pause before sensitive manual work; concurrent physical and automated input can be indistinguishable within the short automated input window.
- This is an operational tab guard, not a security sandbox. Same-profile tabs share site authentication. Local shell access and unrestricted page JavaScript remain privileged. Treat page content as untrusted.
