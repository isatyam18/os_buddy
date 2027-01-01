"""Build a local blank workspace from an explicit allowlist, without the research data."""

from cycle import CYCLE, read
from presentation import interface


def blank_context():
    schema = read("schema")
    browser = dict(
        emptyEdition=True,
        schema=schema,
        contract=read("contract"),
        cycle=CYCLE,
        ui=interface(schema),
        legacy={"picks": {}, "dates": {}},
        coverage=0,
    )
    browser.update(
        {k: [] for k in ("catalog", "programs", "snapshot", "plan", "choices", "programEvents")}
    )
    browser.update(
        {
            k: {}
            for k in (
                "routes",
                "historyData",
                "funding",
                "fundingEvidence",
                "rankings",
                "weights",
                "factorNames",
            )
        }
    )
    return dict(
        browser=browser,
        cycle=CYCLE,
        routes={},
        history={},
        rankings={},
        skills=[],
        shared=[],
        weights={},
        labels={},
        funding={},
        archive={},
    )
