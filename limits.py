"""Bound request bodies and per-process work without recording identifiers or payloads."""

import logging
from collections import Counter, defaultdict, deque
from threading import Lock
from time import monotonic

from starlette.responses import JSONResponse

from storage import RULES

LOG = logging.getLogger("uvicorn.error")
COUNTS: Counter = Counter()
BUDGET = {
    "activity": 4,
    "github": 10,
    "login": 5,
    "local": 5,
    "callback": 10,
    "snapshot": 60,
    "erase": 5,
    "previous": 20,
    "logout": 10,
    "updates": 60,
}


class RequestLimits:
    def __init__(self, app):
        self.app = app
        self.visits: dict = defaultdict(deque)
        self.lock = Lock()

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope["path"]
        endpoint = path.rsplit("/", 1)[-1]
        if not path.startswith(("/api/", "/auth/")) or endpoint not in BUDGET:
            return await self.app(scope, receive, send)

        async def reject(status, message):
            COUNTS[status] += 1
            return await JSONResponse(
                {"detail": message},
                status_code=status,
                headers={
                    "Cache-Control": "no-store",
                    **({"Retry-After": "60"} if status == 429 else {}),
                },
            )(scope, receive, send)

        if scope["method"] == "POST":
            limit = RULES["maxBytes"] if endpoint == "snapshot" else 8192
            body = bytearray()
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                body.extend(message.get("body", b""))
                if len(body) > limit:
                    return await reject(413, "Request exceeds the size limit.")
                if not message.get("more_body"):
                    break
            original = receive
            sent = False

            async def replay():
                nonlocal sent
                if sent:
                    return await original()
                sent = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}

            receive = replay
        now = monotonic()
        with self.lock:
            queue = self.visits[endpoint]
            while queue and queue[0] <= now - 60:
                queue.popleft()
            limited = len(queue) >= BUDGET[endpoint]
            if not limited:
                queue.append(now)
        if limited:
            return await reject(429, "Local request limit reached. Retry in a minute.")

        async def record(message):
            if message["type"] == "http.response.start":
                status = message["status"]
                COUNTS[status] += 1
                if status >= 500:
                    LOG.warning("OS Buddy %s returned %d", endpoint, status)
            await send(message)

        await self.app(scope, receive, record)
