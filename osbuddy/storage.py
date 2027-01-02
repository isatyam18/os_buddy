"""Versioned record storage. Callers own the SQLite transaction and authorization."""

import json
import os
import sqlite3
from datetime import date
from functools import lru_cache

from cryptography.fernet import Fernet, InvalidToken
from fastapi import HTTPException

from osbuddy.cycle import read

RULES = read("contract")
TABLES = tuple(RULES["tables"])
COLLECTIONS = TABLES + ("sessions", "corrections")


@lru_cache(maxsize=1)
def cipher():
    key = os.getenv("OSB_DATA_KEY")
    return Fernet(key.encode()) if key else None


def encode(value):
    raw = json.dumps(value, allow_nan=False, ensure_ascii=False, separators=(",", ":"))
    codec = cipher()
    return "enc:" + codec.encrypt(raw.encode()).decode() if codec else raw


def decode(value):
    if value.startswith("enc:"):
        codec = cipher()
        if codec is None:
            raise HTTPException(503, "Configure the original storage key.")
        try:
            value = codec.decrypt(value[4:].encode()).decode()
        except InvalidToken:
            raise HTTPException(503, "Unable to unlock saved data.") from None
    return json.loads(value)


def validate(planner, *, legacy=False):
    if not isinstance(planner, dict) or planner.get("version") != RULES["version"]:
        raise ValueError()
    if any(
        k in planner and type(planner[k]) is not bool
        for k in ("simple", "dark", "guided", "still", "collapsed")
    ):
        raise ValueError()
    if "setup" in planner:
        prefs_ui = planner["setup"]
        if (
            not isinstance(prefs_ui, dict)
            or not all(isinstance(prefs_ui.get(k), str) for k in ("level", "objective"))
            or type(prefs_ui.get("wait")) is not int
            or not 1 <= prefs_ui["wait"] <= RULES["maxWait"]
            or type(prefs_ui.get("celebrate")) is not bool
            or not isinstance(prefs_ui.get("hidden"), list)
            or not all(isinstance(x, str) for x in prefs_ui["hidden"])
        ):
            raise ValueError()
    if type(planner.get("keepComparison", False)) is not bool:
        raise ValueError()
    compare = planner.get("compareIds", [])
    if (
        not isinstance(compare, list)
        or len(compare) > RULES["maxComparisons"]
        or not all(isinstance(x, str) for x in compare)
    ):
        raise ValueError()
    view = planner.get("workView", {})
    if not isinstance(view, dict) or any(
        type(v) is not bool
        if k == "attention"
        else k not in ("Community", "Repository", "Program", "filter", "boardMode")
        or not isinstance(v, str)
        for k, v in view.items()
    ):
        raise ValueError()
    for name in TABLES:
        if not isinstance(planner[name], list):
            raise ValueError()
        for row in planner[name]:
            if not isinstance(row, dict) or not isinstance(row.get("title"), str):
                raise ValueError()
            for field, value in row.items():
                if field in {"constructor", "prototype", "__proto__"} or not (
                    isinstance(value, str) or field == "done" and isinstance(value, bool)
                ):
                    raise ValueError()
    for name in COLLECTIONS:
        rows = planner.get(name, [])
        if not isinstance(rows, list) or len(rows) > RULES["maxRows"]:
            raise ValueError()
        reserved = {r["uid"] for r in rows if isinstance(r, dict) and isinstance(r.get("uid"), str)}
        suffix = 0
        ids = set()
        for i, row in enumerate(rows):
            if not isinstance(row, dict):
                raise ValueError()
            if "uid" not in row:
                suffix = max(i, suffix)
                while f"{name}-{suffix}" in reserved:
                    suffix += 1
                row["uid"] = f"{name}-{suffix}"
                reserved.add(row["uid"])
            uid = row["uid"]
            if not isinstance(uid, str) or not 0 < len(uid) <= RULES["maxId"] or uid in ids:
                raise ValueError()
            ids.add(uid)
    daily: dict[str, float] = {}
    for s in planner.get("sessions", []):
        if (
            type(s.get("hours")) not in (int, float)
            or not 0 < s["hours"] <= RULES["maxHours"]
            or not all(isinstance(s.get(k), str) for k in ("day", "work"))
        ):
            raise ValueError()
        if date.fromisoformat(s["day"]).isoformat() != s["day"]:
            raise ValueError()
        day = s["day"]
        daily[day] = daily.get(day, 0) + s["hours"]
        if not legacy and daily[day] > RULES["maxHours"]:
            raise ValueError("Daily hours exceed the planner limit")
    for c in planner.get("corrections", []):
        if not all(
            isinstance(c.get(k), str) for k in ("program", "org", "year", "source", "change")
        ) or not c["source"].startswith("https://"):
            raise ValueError()
    if "goal" in planner and (
        type(planner["goal"]) is not int or not 1 <= planner["goal"] <= RULES["maxGoal"]
    ):
        raise ValueError()
    if planner.get("lead", "7") not in RULES["lead"]:
        raise ValueError()
    if "profile" in planner and not all(
        isinstance(planner["profile"].get(k), str) for k in ("alias", "handle")
    ):
        raise ValueError()
    if "preferences" in planner:
        prefs = planner["preferences"]
        if (
            not isinstance(prefs.get("sample", False), bool)
            or not all(isinstance(prefs.get(k), str) for k in ("topic", "paid", "program"))
            or not isinstance(prefs.get("skills"), list)
            or not all(isinstance(s, str) for s in prefs["skills"])
        ):
            raise ValueError()
    if not isinstance(planner.get("picks", []), list) or not all(
        isinstance(p, str) for p in planner.get("picks", [])
    ):
        raise ValueError()
    if "syncBase" in planner:
        raise ValueError()
    json.dumps(planner, allow_nan=False, ensure_ascii=False).encode()


def load(db, owner):
    row = db.execute("SELECT rev,body FROM snapshots WHERE owner=?", (owner,)).fetchone()
    if not row:
        return 0, None
    planner = decode(row[1])
    for key, body in db.execute(
        "SELECT kind,body FROM records WHERE owner=? ORDER BY kind,position", (owner,)
    ):
        planner[key].append(decode(body))
    return row[0], planner


def write(db, owner, revision, planner):
    meta = dict(planner)
    existing = {
        (name, uid): (position, body)
        for name, uid, position, body in db.execute(
            "SELECT kind,uid,position,body FROM records WHERE owner=?", (owner,)
        )
    }
    changed = []
    for name in COLLECTIONS:
        if name in planner:
            meta[name] = []
            for i, row in enumerate(planner[name]):
                previous = existing.pop((name, row["uid"]), None)
                if (
                    previous
                    and i == previous[0]
                    and decode(previous[1]) == row
                    and (not cipher() or previous[1].startswith("enc:"))
                ):
                    continue
                changed.append((owner, name, row["uid"], i, encode(row)))
    db.executemany(
        "DELETE FROM records WHERE owner=? AND kind=? AND uid=?",
        ((owner, name, uid) for name, uid in existing),
    )
    db.executemany(
        "INSERT INTO records VALUES(?,?,?,?,?) ON CONFLICT(owner,kind,uid) DO UPDATE SET position=excluded.position,body=excluded.body",
        changed,
    )
    db.execute(
        "INSERT INTO snapshots VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET rev=excluded.rev,body=excluded.body",
        (owner, revision, encode(meta)),
    )


def migrate(db: sqlite3.Connection):
    db.execute("PRAGMA secure_delete=ON")
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if version > 2:
        raise RuntimeError("Unsupported database version")
    if version == 0:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("PRAGMA user_version").fetchone()[0] == 0:
            db.execute(
                "CREATE TABLE records(owner TEXT,kind TEXT,uid TEXT,position INTEGER,body TEXT,PRIMARY KEY(owner,kind,uid))"
            )
            db.execute("CREATE TABLE recovery(owner TEXT PRIMARY KEY,body TEXT)")
            db.execute("CREATE INDEX session_owner ON sessions(owner)")
            db.execute(
                "CREATE TRIGGER cleanup AFTER DELETE ON snapshots BEGIN DELETE FROM records WHERE owner=OLD.owner; DELETE FROM recovery WHERE owner=OLD.owner; END"
            )
            legacy = db.execute("SELECT owner,rev,body FROM snapshots").fetchall()
            for owner, rev, body in legacy:
                planner = decode(body)
                validate(planner, legacy=True)
                write(db, owner, rev, planner)
        db.execute("PRAGMA user_version=1")
        db.commit()
    if version < 2:
        db.execute("BEGIN IMMEDIATE")
        db.execute(
            "CREATE TABLE IF NOT EXISTS revision_history(owner TEXT,rev INTEGER,body TEXT,PRIMARY KEY(owner,rev))"
        )
        db.execute(
            "CREATE TRIGGER IF NOT EXISTS purge_revisions AFTER DELETE ON snapshots BEGIN DELETE FROM revision_history WHERE owner=OLD.owner; END"
        )
        db.execute("PRAGMA user_version=2")
        db.commit()
