"""Public evidence for the additional program tabs. Keep source types distinct."""

import re
from concurrent.futures import ThreadPoolExecutor
from html import unescape

# Annual records and current directories have different interpretations.
COVERAGE = {
    "gs": "Annual organizations",
    "out": "Cohort communities",
    "cncf": "Term projects",
    "lfdt": "Mentorship project families",
    "mainframe": "Open Mainframe project titles in LFX",
    "django": "Projects in selected team introductions",
    "kde": "Selected project headings",
    "bitcoin": "Cohort announcement organizations",
    "mlh": "Current fellowship tracks",
    "ifos": "Current host and application timeline",
    "hack": "Event partner projects",
    "haskell": "Haskell entries in GSoC",
    "lfx": "LFX programs by term start year",
    "oct": "Recent GitHub repositories tagged hacktoberfest (up to 30)",
}
CURRENT = {"mlh", "ifos", "oct"}
LFX = "https://mentorship.linuxfoundation.org/api/programs"
KDE = "https://mentorship.kde.org"
DJANGO = "https://djangonaut.space"
ALIASES = {
    "cncf": {"the update framework (tuf)": "tuf"},
    "lfdt": {"fabric": "hyperledger fabric", "cacti": "hyperledger cacti"},
    "django": {"django": "django core", "djangocms": "django cms"},
}


def extra_sources(year, history):
    yield (
        "lfdt",
        (
            "https://lf-decentralized-trust-mentorships.github.io/"
            f"mentorship-program/latest/projects/{year}/"
        ),
    )
    for key, base, index in (("django", DJANGO, "/comms/"), ("kde", KDE, "/blog/")):
        urls = list(history[key][0]["refs"].get(str(year), []))
        if key == "django" and year == 2026:
            urls.append(DJANGO + "/comms/2026/10/07/2026-session-7-team-introductions/")
        for url in urls or [base + index]:
            if not url.startswith(base + index):
                raise ValueError("Unexpected announcement host")
            yield key, url
    yield (
        "bitcoin",
        (
            f"https://blog.summerofbitcoin.org/summer-of-bitcoin-{year}-"
            "announcing-the-next-generation-of-bitcoin-builders/"
        ),
    )
    yield "hack", f"https://www.fossunited.org/fosshack/{year}/partner-projects"
    yield "mlh", "https://fellowship.mlh.com/"
    yield "ifos", "https://kubestellar.io/en/programs/ifos"
    yield (
        "oct",
        (
            "https://api.github.com/search/repositories?"
            "q=topic%3Ahacktoberfest+archived%3Afalse&sort=updated&per_page=30"
        ),
    )


def clean(value):
    return " ".join(unescape(re.sub("<[^>]*>", " ", value)).split())


def blocks(html, tag):
    return [clean(v) for v in re.findall(rf"<(?:{tag})\b[^>]*>(.*?)</(?:{tag})>", html, re.I | re.S)]


def announcements(program, html, year):
    pattern = (
        rf"/comms/{year}/\d\d/\d\d/[\w-]*team-intro[\w-]*/"
        if program == "django"
        else rf"/blog/{year}-\d\d-\d\d-sok-\d\d-welcome/"
    )
    base = DJANGO if program == "django" else KDE
    paths = sorted(set(re.findall(pattern, html)))
    if not paths or len(paths) > 12:
        raise ValueError("No matching announcements")
    return [base + path for path in paths]


def families(html):
    result = []
    for table in re.findall(r"<table\b[^>]*>(.*?)</table>", html, re.S | re.I):
        headings = blocks(table, "th")
        for row in re.findall(r"<tr\b[^>]*>(.*?)</tr>", table, re.S | re.I):
            cells = blocks(row, "td")
            if not cells:
                continue
            if "Related Project(s)" in headings:
                result.extend(cells[headings.index("Related Project(s)")].split(","))
            elif "Mentorship on LFX" in headings:
                result.extend(
                    re.findall(
                        r"\b(?:Cacti|Fabric|Solang|Web3j|Besu|Hiero|Paladin|Identus)\b", cells[0], re.I
                    )
                )
    return result


def parse(program, response, year):
    html = response.text
    if program == "lfdt":
        names = families(html)
    elif program == "django":
        names = []
        for heading in blocks(html, "h2|h3|h4|h5|h6|p"):
            if heading.startswith("⭐") or " Team - " in heading:
                names.append(heading.lstrip("⭐ ").split(" - ", 1)[-1])
    elif program == "kde":
        article = html.split("</article>")[0]
        names = blocks(article, "h2")
        if str(year) not in clean(article):
            raise ValueError("Wrong KDE edition")
    elif program == "bitcoin":
        section = re.search(r"participating organizations are:.*?<ul[^>]*>(.*?)</ul>", html, re.S | re.I)
        if not section:
            raise ValueError("Missing organization list")
        names = [
            name.removeprefix("and ")
            for item in blocks(section[1], "li")
            for name in re.split(r",\s+| and ", item)
        ]
    elif program == "hack":
        headings = blocks(html, "h3")
        names = [h for h in headings[: headings.index("Steps to Follow")] if h != "Important Note"]
    elif program == "mlh":
        tracks = re.findall(r'href="/programs/([a-z0-9-]+)"', html)
        names = [slug.replace("-", " ").title().replace("Sre", "SRE") for slug in tracks]
    elif program == "ifos":
        timeline = re.search(
            r">Timeline</h\d>\s*(?:<div\b[^>]*>\s*)?<p\b[^>]*>(.*?)</p>", html, re.S | re.I
        )
        if "Interns for Open Source" not in html or not timeline:
            raise ValueError("No program timeline")
        names = ["KubeStellar · " + clean(timeline[1])]
    elif program == "oct":
        result = response.json()
        if result.get("incomplete_results"):
            raise ValueError("Partial search")
        names = [
            r["full_name"]
            for r in result["items"]
            if not r.get("archived")
            and "hacktoberfest" in r["topics"]
            and re.fullmatch(r"[\w.-]+/[\w.-]+", r["full_name"])
        ]
    else:
        raise ValueError("Unknown source")
    return normalize(program, names)


def normalize(program, names):
    records = {}
    for name in names:
        name = " ".join(name.split())
        if not 0 < len(name) <= 300:
            raise ValueError("Invalid program record")
        key = name.casefold()
        records[ALIASES.get(program, {}).get(key, key)] = name
    if not records:
        raise ValueError("No records extracted")
    return records


def directory(client, year):
    """Only retain titles and public foundation names from the paginated catalog."""

    def page(offset):
        response = client.get(LFX, params={"limit": 100, "offset": offset})
        response.raise_for_status()
        return response.json()

    first = page(0)
    total, size = first["total"], len(first["data"])
    if not 0 < size <= total <= 5000 or size < min(total, 50):
        raise ValueError("Unexpected page size")
    records = {}
    with ThreadPoolExecutor(3) as pool:
        rest = pool.map(page, range(size, total, size))
        for batch in [first, *rest]:
            if batch["total"] != total:
                raise ValueError("Directory changed during refresh")
            for row in batch["data"]:
                starts = [str(t.get("startsAt") or "")[:4] for t in row["terms"]]
                paid = row.get("isPaid")
                status = "Stipend" if paid is True else "Unknown"
                if re.search(r"\bunpaid\b", row["name"], re.I):
                    status = "Unknown" if paid is True else "Unpaid"
                records[row["id"]] = (
                    row["name"],
                    (row.get("foundation") or {}).get("name", ""),
                    starts,
                    status,
                )
    if len(records) != total:
        raise ValueError("Partial directory")
    titles, mainframe = [], []
    funding: dict[str, str] = {}
    for title, foundation, years, status in records.values():
        if str(year) not in years:
            continue
        titles.append(title)
        funding[title] = status if funding.get(title, status) == status else "Varies by listing"
        if re.search(
            r"open mainframe|mainframe open education|\bzowe\b", foundation + " " + title, re.I
        ):
            mainframe.append(title)
    return {"lfx": titles, "mainframe": mainframe, "funding": funding}
