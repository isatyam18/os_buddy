"""Public UI configuration shared by the local and offline builds."""

LANES = {
    "Investigating": ["Investigating"],
    "In progress": ["In progress", "Draft PR"],
    "Review": ["In review", "Changes requested"],
    "Done": ["Merged", "Completed", "Closed"],
}


def interface(schema):
    stages = [stage for lane in LANES.values() for stage in lane]
    if sorted(stages) != sorted(schema["Contributions"]["stage"]):
        raise ValueError("Every stage must belong to exactly one board lane")
    return {
        "lanes": LANES,
        "pages": [
            "Dashboard",
            "Explore",
            "Organizations",
            "Programs",
            "Calendar",
            "Plan",
            "Contributions",
            "Applications",
            "Proposals",
            "Contacts",
            "Progress",
            "GitHub",
            "Activity",
            "Community",
            "Sync",
        ],
        "experience": ["New contributor", "Some contributions", "Regular contributor"],
        "objectives": [
            "First merged PR",
            "GSoC preparation",
            "Paid opportunities",
            "Build a portfolio",
            "Track existing work",
        ],
        "sections": {
            "actions": "Attention and activity",
            "resume": "Continue and recommendations",
            "shared": "Shared opportunities",
            "dates": "Upcoming dates",
            "saved": "Shortlist",
        },
        "periods": [7, 30, 90, 365],
        "groups": {
            "Contributions": {
                "title": "Contribution",
                "opened": "Activity and checks",
                "issue": "Links",
                "date": "Follow-up",
            },
            "Applications": {"title": "Application", "idea": "Project links", "date": "Next steps"},
            "Contacts": {"title": "Contact", "date": "Follow-up"},
        },
    }
