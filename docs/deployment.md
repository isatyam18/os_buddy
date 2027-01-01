# Packaging and rollback

Build with `python app.py build` and `python release.py --blank`. Check both the ZIP and adjacent checksum. A blank planner omits the research inputs and uses a distinct storage key. It is a local preview. Never copy the whole project directory to a web host.

The full edition requires `python release.py --check-public`. Decisions in `distribution.json` must record a permitted or removed disposition, evidence, reviewer and ISO date for each category, plus the reviewed digest. Check the source inventory against all data files. A structured record cannot determine legal sufficiency.

Publication is manual. The workflow depends on reusable quality and secret checks, the public review gate and protected environments. Check the exact artifact for source notices and private material. Retain a previously approved ZIP with its checksum. To roll back a static release, use the previous approved version through the normal reviewed process. For SQLite rollback, stop the server and restore a compatible pre-migration copy.
