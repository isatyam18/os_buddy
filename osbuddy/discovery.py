"""Build offline recommendation indexes from the same evidence used by the planner."""

import re
from urllib.parse import quote, urlsplit

# Separate language names such as Java vs JavaScript and C vs C++.
SKILLS = (
    "Python",
    "JavaScript",
    "TypeScript",
    "Java",
    "Go",
    "Rust",
    "C",
    "C++",
    "C#",
    "Kotlin",
    "Ruby",
    "PHP",
    "Swift",
    "Django",
    "React",
    "Kubernetes",
    "Android",
    "Linux",
    "Machine learning",
    "Documentation",
    "Design",
)
SYNONYMS = {
    "Go": ["golang"],
    "JavaScript": ["js"],
    "TypeScript": ["ts"],
    "Machine learning": ["ml", "ai", "deep learning"],
    "Kubernetes": ["k8s"],
    "Documentation": ["docs"],
}


def skill_tags(text):
    result = []
    for skill in SKILLS:
        names = [skill, *SYNONYMS.get(skill, [])]
        if any(
            re.search(r"(?<![\w+#])" + re.escape(name) + r"(?![\w+#])", text, re.I) for name in names
        ):
            result.append(skill)
    return result


def repository(url):
    parsed = urlsplit(url)
    path = parsed.path.strip("/")
    if parsed.hostname == "github.com" and re.fullmatch(r"[\w-]+/[\w.-]+", path):
        return path
    return ""


def discover(history, rankings, catalog):
    directory = {item["title"]: item for item in catalog}
    choices = []
    for key, rows in history.items():
        for index, community in enumerate(rows):
            score = rankings[key][index]
            metrics = score["metrics"]
            org = directory.get(community.get("match"), {})
            text = " ".join([community["topic"], org.get("stack", ""), org.get("area", "")])
            repo = repository(community["url"]) or repository(metrics["repo"])
            choices.append(
                {
                    "uid": key + "/" + quote(community["name"], safe=""),
                    "id": key,
                    "index": index,
                    "name": community["name"],
                    "topic": community["topic"],
                    "url": community["url"],
                    "repo": repo,
                    "skills": skill_tags(text),
                    "confidence": score["confidence"],
                    "funded": score["factors"]["funding"],
                    "years": metrics["years"],
                    "evidence": score["known"],
                    "rank": score["rank"],
                    "priority": score["total"],
                }
            )
    # Round-robin across programs rather than comparing scores from different cohorts.
    return sorted(
        choices,
        key=lambda x: (x["confidence"] == "Limited", x["rank"] or 1000, x["id"], x["name"].casefold()),
    )
