"""Pipeline stages: order, labels, usual probabilities and open/closed."""

STAGES = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES = ("won", "lost")

LABELS = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}

# R-DATA-05
USUAL_PROBABILITY = {"new": 10, "qualified": 25, "proposal": 50, "negotiation": 75, "won": 100, "lost": 0}


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def furthest(current: str, new_stage: str) -> str:
    """The further of an open `current` furthest stage and a `new_stage` (Concern 4).

    Won and Lost aren't open stages, so they leave the furthest stage as it is.
    """
    if not is_open(new_stage):
        return current
    return max(current, new_stage, key=OPEN_STAGES.index)
