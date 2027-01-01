# Verification

Start in the [project environment](../README.md#run-the-python-app). Install Chrome and Node.js. The [checks workflow](../.github/workflows/checks.yml) pins the development tools. Run these commands from the project root in PowerShell.

```powershell
python -m pip install coverage==7.15.2 mypy==1.16.1 ruff==0.17.0
python -m ruff check .
python -m ruff format --check .
python -m mypy
python -m coverage run -m unittest discover -s tests
python -m coverage report
python app.py build
python release.py --blank --check-public
npm ci --ignore-scripts
$blank = Join-Path ([System.IO.Path]::GetTempPath()) ([System.Guid]::NewGuid().ToString())
python -m zipfile -e dist/os-buddy-blank.zip $blank
node tests/blank.cjs $blank
npm test
npm run benchmark
python tests/browser_server.py
```

Use Chrome by default. For Playwright Firefox or WebKit install the engine and set `OSB_BROWSER` to `firefox` or `webkit`. Browser profiles and fixtures are synthetic. Benchmark timings include rendering and layout in a private workspace, excluding network and disk. Compare repeated runs on the same machine.

Check zoom, keyboard-only navigation and blocked storage separately. The tests compare the checked-in offline page with a fresh render before packaging.

## Manual checks still required

- With a configured local OAuth app and a test account, start sign-in from Sync. Cancel once, then complete sign-in and verify the expected account. Disconnect and verify the local planner remains. Keep authorization values out of logs and reports.
- On a physical narrow phone, add a contribution, open the keyboard, save, rotate the device and reload. Verify that controls remain reachable and the contribution appears exactly once.
- With a screen reader, check skip navigation, the current page, dialog name, required fields, error announcements, save status and focus return after closing the editor. Record the operating system, browser and assistive technology versions separately.
