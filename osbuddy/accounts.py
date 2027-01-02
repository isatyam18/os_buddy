"""Optional local snapshots. No GitHub access tokens are stored."""

import base64
import hashlib
import json
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from starlette.concurrency import run_in_threadpool

from osbuddy import storage
from osbuddy.snapshots import apply_delta, encoded_size
from osbuddy.storage import TABLES as TABLES

router = APIRouter()
DB = Path.home() / ".os_buddy" / "planner.sqlite3"
COOKIE = "osbuddy_session"


@contextmanager
def database():
    DB.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(DB, timeout=5)
    try:
        with db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS snapshots (owner TEXT PRIMARY KEY, rev INTEGER, body TEXT)"
            )
            db.execute(
                "CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, owner TEXT, login TEXT, expires INTEGER)"
            )
            db.execute(
                "CREATE TABLE IF NOT EXISTS pending (state TEXT PRIMARY KEY, verifier TEXT, expires INTEGER)"
            )
            storage.migrate(db)
            yield db
    finally:
        db.close()


def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()


def credentials():
    return os.getenv("OSB_GITHUB_CLIENT_ID"), os.getenv("OSB_GITHUB_CLIENT_SECRET")


def origin(req):
    return str(req.base_url).rstrip("/")


def same_site(req):
    if req.headers.get("origin") != origin(req) or req.headers.get("x-os-buddy") != "1":
        raise HTTPException(403, "Open OS Buddy directly on this server.")


def session(db, req):
    sid = digest(req.cookies.get(COOKIE, ""))
    return db.execute(
        "SELECT owner, login FROM sessions WHERE sid=? AND expires>?", (sid, time.time())
    ).fetchone()


def sign_in(req, owner, login):
    sid = secrets.token_urlsafe(32)
    with database() as db:
        db.execute(
            "DELETE FROM snapshots WHERE owner LIKE 'local:%' AND owner NOT IN "
            "(SELECT owner FROM sessions WHERE expires>?)",
            (time.time(),),
        )
        db.execute(
            "DELETE FROM sessions WHERE expires<=? OR sid=?",
            (time.time(), digest(req.cookies.get(COOKIE, ""))),
        )
        db.execute(
            "INSERT INTO sessions VALUES(?,?,?,?)",
            (digest(sid), owner, login, int(time.time()) + 2592000),
        )
    response = RedirectResponse("/#Sync", 303) if login else JSONResponse({"ok": True})
    response.set_cookie(
        COOKIE, sid, httponly=True, secure=req.url.scheme == "https", samesite="strict", max_age=2592000
    )
    return response


@router.post("/api/local")
def local(req: Request):
    same_site(req)
    with database() as db:
        if session(db, req):
            raise HTTPException(409, "Already connected.")
    return sign_in(req, "local:" + secrets.token_urlsafe(24), "")


@router.post("/api/logout")
def logout(req: Request):
    same_site(req)
    with database() as db:
        user = session(db, req)
        if user and user[0].startswith("local:"):
            db.execute("DELETE FROM snapshots WHERE owner=?", (user[0],))
        db.execute("DELETE FROM sessions WHERE sid=?", (digest(req.cookies.get(COOKIE, "")),))
    response = JSONResponse({"ok": True})
    response.delete_cookie(COOKIE)
    return response


@router.post("/api/login")
def login(req: Request):
    same_site(req)
    client, secret = credentials()
    if not client or not secret:
        raise HTTPException(503, "GitHub login is not configured.")
    state, verifier = secrets.token_urlsafe(32), secrets.token_urlsafe(48)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
    with database() as db:
        db.execute("DELETE FROM pending WHERE expires<=?", (time.time(),))
        db.execute(
            "INSERT INTO pending VALUES(?,?,?)", (digest(state), verifier, int(time.time()) + 600)
        )
    params = dict(
        client_id=client,
        redirect_uri=origin(req) + "/auth/callback",
        scope="",
        state=state,
        code_challenge=challenge,
        code_challenge_method="S256",
    )
    response = JSONResponse({"url": "https://github.com/login/oauth/authorize?" + urlencode(params)})
    response.set_cookie(
        "osbuddy_flow",
        state,
        httponly=True,
        secure=req.url.scheme == "https",
        samesite="lax",
        max_age=600,
        path="/auth",
    )
    return response


def identity(code, verifier, redirect):
    client, secret = credentials()
    with httpx.Client(timeout=12, trust_env=False) as api:
        result = api.post(
            "https://github.com/login/oauth/access_token",
            headers={"Accept": "application/json"},
            data=dict(
                client_id=client,
                client_secret=secret,
                code=code,
                redirect_uri=redirect,
                code_verifier=verifier,
            ),
        )
        result.raise_for_status()
        token = result.json()["access_token"]
        if (
            not isinstance(token, str)
            or not token
            or not token.isascii()
            or not token.isprintable()
            or " " in token
        ):
            raise ValueError("Invalid token response")
        user = api.get("https://api.github.com/user", headers={"Authorization": "Bearer " + token})
        user.raise_for_status()
        profile = user.json()
        uid, login = profile["id"], profile["login"]
        if type(uid) is not int or uid <= 0 or not isinstance(login, str) or not login.strip():
            raise ValueError("Invalid profile response")
        return f"github:{uid}", login


@router.get("/auth/callback")
def callback(req: Request, code: str = "", state: str = ""):
    if (
        not code
        or not state
        or not secrets.compare_digest(state.encode(), req.cookies.get("osbuddy_flow", "").encode())
    ):
        raise HTTPException(400, "Invalid sign-in. Return to Sync and try again.")
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        pending = db.execute(
            "SELECT verifier FROM pending WHERE state=? AND expires>?", (digest(state), time.time())
        ).fetchone()
        db.execute("DELETE FROM pending WHERE state=?", (digest(state),))
    if not pending or not all(credentials()):
        raise HTTPException(400, "Sign-in expired.")
    try:
        owner, name = identity(code, pending[0], origin(req) + "/auth/callback")
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        raise HTTPException(502, "GitHub sign-in failed. Return to Sync and try again.") from None
    response = sign_in(req, owner, name)
    response.delete_cookie("osbuddy_flow", path="/auth")
    return response


@router.get("/api/snapshot")
def snapshot(req: Request):
    with database() as db:
        user = session(db, req)
        db.execute("BEGIN")
        revision, planner = storage.load(db, user[0]) if user else (0, None)
        revisions = (
            [
                r[0]
                for r in db.execute(
                    "SELECT rev FROM revision_history WHERE owner=? ORDER BY rev DESC", (user[0],)
                )
            ]
            if user
            else []
        )
        previous = bool(
            user and db.execute("SELECT 1 FROM recovery WHERE owner=?", (user[0],)).fetchone()
        )
    return {
        "enabled": all(credentials()),
        "connected": bool(user),
        "login": user[1] if user else "",
        "profile": digest(user[0]) if user else "",
        "revision": revision,
        "planner": planner,
        "previous": previous,
        "revisions": revisions,
        "encrypted": bool(storage.cipher()),
    }


def verify(db, req, payload):
    db.execute("BEGIN IMMEDIATE")
    user = session(db, req)
    if not user:
        raise HTTPException(401, "Connect again.")
    owner = user[0]
    if payload.get("profile") != digest(owner):
        raise HTTPException(409, "The connected profile changed. Reopen Sync.")
    revision, planner = storage.load(db, owner)
    if payload.get("revision") != revision:
        raise HTTPException(409, "Newer server copy. Export your work before loading it.")
    return owner, revision, planner


@router.post("/api/previous")
def previous(req: Request, payload: dict):
    same_site(req)
    with database() as db:
        owner, _, _ = verify(db, req, payload)
        if "restore" in payload:
            target = payload["restore"]
            if type(target) is not int or not 0 < target < payload["revision"]:
                raise HTTPException(422, "Choose an earlier revision.")
            row = db.execute(
                "SELECT body FROM revision_history WHERE owner=? AND rev=?", (owner, target)
            ).fetchone()
        else:
            row = db.execute("SELECT body FROM recovery WHERE owner=?", (owner,)).fetchone()
        if not row:
            raise HTTPException(404, "No earlier revision.")
        return {"planner": storage.decode(row[0])}


@router.post("/api/erase")
def erase(req: Request, payload: dict):
    same_site(req)
    with database() as db:
        owner, _, _ = verify(db, req, payload)
        db.execute("DELETE FROM snapshots WHERE owner=?", (owner,))
        db.execute("DELETE FROM sessions WHERE owner=?", (owner,))
    response = JSONResponse({"ok": True})
    response.delete_cookie(COOKIE)
    return response


def commit(req, payload):
    with database() as db:
        owner, rev, old = verify(db, req, payload)
        if "delta" in payload:
            if old is None:
                raise HTTPException(409, "Full snapshot required.")
            try:
                planner = apply_delta(old, payload["delta"], storage.COLLECTIONS)
                storage.validate(planner)
                if encoded_size(planner) > storage.RULES["maxBytes"]:
                    raise HTTPException(413, "Result exceeds 3 MB.")
                payload["planner"] = planner
            except (KeyError, AttributeError, TypeError, ValueError, RecursionError):
                raise HTTPException(422, "Invalid changes.") from None
        if old is not None:
            encoded = storage.encode(old)
            db.execute("INSERT OR REPLACE INTO recovery VALUES(?,?)", (owner, encoded))
            db.execute("INSERT OR REPLACE INTO revision_history VALUES(?,?,?)", (owner, rev, encoded))
            db.execute(
                "DELETE FROM revision_history WHERE owner=? AND rev<=?",
                (owner, rev - storage.RULES["historyLimit"]),
            )
        storage.write(db, owner, rev + 1, payload["planner"])
    return {"revision": rev + 1}


@router.post("/api/snapshot")
async def store_snapshot(req: Request):
    same_site(req)
    buf = bytearray()
    async for chunk in req.stream():
        buf.extend(chunk)
        if len(buf) > storage.RULES["maxBytes"]:
            raise HTTPException(413, "Snapshot exceeds 3 MB.")
    try:
        payload = json.loads(buf)
        if "delta" in payload:
            if (
                type(payload["revision"]) is not int
                or "planner" in payload
                or not isinstance(payload["delta"], dict)
            ):
                raise ValueError()
            return await run_in_threadpool(commit, req, payload)
        rev, planner = payload["revision"], payload["planner"]
        if (
            type(rev) is not int
            or not isinstance(planner, dict)
            or planner.get("version") != storage.RULES["version"]
        ):
            raise ValueError()
        storage.validate(planner)
    except (TypeError, KeyError, ValueError, RecursionError, AttributeError):
        raise HTTPException(422, "Invalid planner snapshot.") from None
    return await run_in_threadpool(commit, req, payload)
