"""Pure, revision-independent snapshot transformations. Call after owner verification."""

import json
from collections.abc import Iterable


def apply_delta(old: dict, delta: dict, collections: Iterable[str]) -> dict:
    if not isinstance(delta, dict) or set(delta) != {"meta", "changes"}:
        raise ValueError("Invalid change set")
    meta, changes = delta["meta"], delta["changes"]
    keys = set(collections)
    if (
        not isinstance(meta, dict)
        or not isinstance(changes, dict)
        or keys.intersection(meta)
        or set(changes) - keys
    ):
        raise ValueError("Unexpected collection")
    result = dict(meta)
    for key in keys:
        if key not in changes:
            if key in old:
                result[key] = old[key]
            continue
        ops = changes[key]
        if (
            not isinstance(ops, dict)
            or set(ops) != {"put", "remove", "order"}
            or not all(isinstance(v, list) for v in ops.values())
        ):
            raise ValueError("Invalid change set")
        records = {r["uid"]: r for r in old.get(key, [])}
        seen = set()
        for uid in ops["remove"]:
            if uid not in records:
                raise ValueError("Record no longer exists")
            del records[uid]
            seen.add(uid)
        for row in ops["put"]:
            uid = row["uid"]
            if uid in seen:
                raise ValueError("Repeated ID")
            seen.add(uid)
            records[uid] = row
        order = ops["order"]
        if set(order) != records.keys() or len(order) != len(records):
            raise ValueError("Incomplete order")
        result[key] = [records[uid] for uid in order]
    return result


def encoded_size(planner):
    return len(json.dumps(planner, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode())
