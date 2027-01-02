# Privacy and local storage

OS Buddy saves your records and up to four earlier versions in IndexedDB. An older localStorage copy may still be present after migration. **Clear browser data** removes records and recovery history for this planner in the current browser. A private workspace keeps the planner in memory for that tab. It can still access a connected server profile through cookies. OS Buddy does not automatically upload planner records. GitHub Pages sites under the same hostname share a browser storage origin. Prefer the local server for sensitive work. Use a trusted browser profile. Other scripts on the same web origin can read that origin’s storage.

## Browser drafts

Unfinished entry forms use unencrypted tab session storage for draft recovery. They can survive reloads and browser session restoration. Discard sensitive drafts explicitly. Private mode keeps entry drafts in memory. Backups and sync exclude these temporary forms. Saved proposal drafts, saved filters, setup preferences and optional remembered comparisons are part of your planner.

## Optional local sync

The server listens on loopback. **Save to SQLite** updates a full server snapshot using a full or incremental request. The server stores saved proposals, notes and preferences in `~/.os_buddy/planner.sqlite3` on that computer. Record contents are unencrypted by default. Keep the computer private. Avoid untrusted services on the same host because cookies are shared across ports. Do not expose this server to the public.

Sync uses a 30-day session cookie. Disconnecting clears the session and deletes a temporary profile’s snapshot. Expired temporary snapshots are cleaned up at a subsequent sign-in. GitHub-linked snapshots remain on disk after disconnect. Disconnect does not erase browser storage. Use a separate browser profile per person.

### Optional encryption and deletion

Set `OSB_DATA_KEY` to a persistent Fernet key through a trusted secret manager **before** starting the server. Keep it separate from the SQLite file. A missing or incorrect key prevents reading encrypted records. Newly saved record bodies, planner metadata and the recovery copy use this key. Existing unencrypted accounts must be saved again. SQLite identifiers, session metadata and database structure remain readable.

**Delete server data** removes the connected OS Buddy profile’s saved records, retained revisions and sessions. It cannot remove external backups or a GitHub account. **Clear browser data** affects this browser only. Disconnecting alone keeps browser records. Use a separate browser profile per person and clear local data before changing users.

**Encrypted backup** uses Web Crypto, PBKDF2-SHA256 with a fresh salt and 600,000 iterations, and AES-256-GCM. Use a long unique password. There is no password recovery. This protection is specific to the encrypted download. Ordinary exports and IndexedDB are not encrypted by OS Buddy.

### Optional GitHub setup

The app works without credentials. To enable sign-in, configure a GitHub OAuth app for the local server, using `http://127.0.0.1:8000/auth/callback` as the callback. Set `OSB_GITHUB_CLIENT_ID` and `OSB_GITHUB_CLIENT_SECRET` in the server process using a trusted secret manager. Restart Python and use the same host and port. Never put credentials in the project, browser or static site.

Sign-in uses [GitHub’s OAuth flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) with a one-use state and PKCE. It requests no additional scopes. The server uses the token for identity lookup and discards it. It stores a GitHub ID and session login. No tracker data is sent to GitHub for sync.

Save on one browser and load on another signed into the same GitHub account on the same server. Two independent installations do not share a database. A changed server revision blocks a stale save. Back up both copies and reconcile edits manually.

## Exports and public requests

Community corrections include your display name, public handle and submitted correction. Recognition uses local records and is self-reported. Proposal downloads contain your draft. Review files before sharing. Activity sends a public repository name to GitHub and retrieves public reviews through Python.

Use **Save backup** to download a JSON copy. Record contents are unencrypted by default. CSV exports can include your notes. Keep both private. Only restore a backup you trust. Restoration replaces the current data after confirmation.

Clicking **Refresh PR** sends a public repository owner, repository name and PR number to the GitHub API. No GitHub credential is required. GitHub can see network information such as your IP address. Rate limits and offline errors can prevent refresh. The rest of the tracker still works locally.

**Search GitHub** sends the username or repository, filters and page number through the Python server to GitHub. Offline search links share the query when opened. Use public details only. Imported records and remembered preferences are saved in your browser and included in backups. Calendar downloads can include personal follow-ups. Check the selected events before sharing a calendar.

External links open third-party websites. Check their policies before sharing information. Never enter passwords, secrets or private mentor conversations. To clear all progress, remove any server copy, browser data and downloaded copies. Browser storage for a local file can vary by browser.

## Other local records and downloads

The browser stores the last backup request time in localStorage outside private mode. Clear browser data removes this timestamp. Search terms remain local. Shared project links contain a public program ID and community name. A local file URL can include a private folder path. Do not share it.

**Download server copy** exports an unencrypted snapshot. **Keep local edits for next save** changes the revision and profile association after confirmation. Check the account before saving. Replacing an existing server copy requires another explicit action.

## Recovery and conflicts

1. Stop editing in other tabs. Export any unsynced work first.
2. Open the storage indicator and select **Storage & recovery**. The current workspace and the stored copy can differ. Both exports here are plain JSON.
3. If initialization failed, export the stored copy as-is. Default records on screen are temporary. Keep the original file private.
4. Inspect the counts of a prior save. Restore only when ready to replace your workspace and unfinished drafts. Use Sync separately for server history.
5. If two tabs edited the same item, export both copies and reconcile manually. Retry only after resolving the storage issue. A stale revision is rejected.
6. For quota errors, free browser space without clearing OS Buddy. For a size limit, export before removing old records. Use an encrypted backup when possible.

History retains up to four prior saves. A profile change may clear local history. Browser data removal and server deletion are separate. Keep independent backups.
