# OS Buddy security policy

## Reporting a vulnerability

Use the repository’s [Security tab](https://github.com/isatyam18/os_buddy/security). If **Report a vulnerability** is available, submit a private report there. Otherwise, use a private contact method published on the [maintainer’s profile](https://github.com/isatyam18). If neither option is available, keep the details private until a confidential channel is available.

Keep vulnerability details out of public issues, pull requests and discussions. Include the following in a private report.

- The affected version or commit, browser and operating system.
- Whether you used GitHub Pages, the Python server or the offline file.
- The affected feature, expected behavior, observed impact and minimal steps using synthetic data.
- Any workaround you found.

Never include credentials, cookies, OAuth codes, account details, private proposals, real backups or SQLite databases. If credentials were exposed, revoke or rotate them promptly. Test only on systems and accounts you control.

## Scope and follow-up

Report problems in the current development version, including unintended access to snapshots, unsafe imports, disclosure of private data or unexpected behavior in generated pages. For an older version, include its revision even if you cannot retest. I use private reports to reproduce issues, assess impact and prepare fixes before disclosure.

## Running locally

Keep the Python server on loopback. Protect browser storage, saved files and the SQLite database and any separately managed storage key. Configure optional GitHub credentials only in the server environment. Review the [privacy guide](PRIVACY.md) before storing personal information or sharing exports.
