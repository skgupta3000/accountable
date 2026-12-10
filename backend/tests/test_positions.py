"""Card order on the board: fractional positions with renumbering (R-API-10)."""

from itertools import pairwise

import pytest
from sqlalchemy import select

from accountable.crm.tables import deals


def column(client, stage):
    board = client.get("/api/pipeline").json()
    return [d["name"] for d in next(c for c in board["columns"] if c["stage"] == stage)["deals"]]


def move(client, deal, stage, before=None, after=None):
    body = {"stage": stage, "before_id": before and before["id"], "after_id": after and after["id"]}
    response = client.post(f"/api/deals/{deal['id']}/move", json=body)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture
def cards(make):
    org = make.org()
    # Each new deal goes on top, so create them bottom first.
    made = {name: make.deal(org, name, stage="proposal") for name in ("E", "D", "C", "B", "A")}
    made["X"] = make.deal(org, "X", stage="new")
    return made


def test_new_deals_go_on_top(client, cards):
    assert column(client, "proposal") == ["A", "B", "C", "D", "E"]


def test_move_within_a_column_lower_and_higher(client, cards):
    move(client, cards["A"], "proposal", before=cards["C"], after=cards["D"])
    assert column(client, "proposal") == ["B", "C", "A", "D", "E"]
    move(client, cards["E"], "proposal", after=cards["B"])
    assert column(client, "proposal") == ["E", "B", "C", "A", "D"]
    move(client, cards["E"], "proposal", before=cards["D"])
    assert column(client, "proposal") == ["B", "C", "A", "D", "E"]


def test_move_between_columns_lands_in_the_right_place(client, cards):
    moved = move(client, cards["X"], "proposal", before=cards["B"], after=cards["C"])
    assert moved["stage"] == "proposal" and moved["probability"] == 50
    assert column(client, "proposal") == ["A", "B", "X", "C", "D", "E"]
    assert column(client, "new") == []
    move(client, cards["X"], "new")
    assert column(client, "new") == ["X"]


def test_renumbering_after_hundreds_of_moves_in_one_spot_keeps_order(client, cards, engine):
    # Keep dropping a card just below A: the gap halves every time until the column is renumbered.
    order = ["A", "B", "C", "D", "E"]
    for i in range(300):
        name = order[2] if i % 2 == 0 else order[1]
        target = order.index(name)
        order.pop(target)
        order.insert(1, name)
        move(client, cards[name], "proposal", before=cards["A"], after=cards[order[2]])
    assert column(client, "proposal") == order
    with engine.connect() as conn:
        positions = (
            conn.execute(select(deals.c.position).where(deals.c.stage == "proposal").order_by(deals.c.position))
            .scalars()
            .all()
        )
    assert len(set(positions)) == 5
    gaps = [b - a for a, b in pairwise(positions)]
    assert min(gaps) > 1e-9


def test_neighbour_from_another_column_is_refused(client, cards):
    response = client.post(f"/api/deals/{cards['A']['id']}/move", json={"stage": "new", "before_id": cards["B"]["id"]})
    assert response.status_code == 400
    assert "Refresh" in response.json()["detail"]
    assert column(client, "proposal") == ["A", "B", "C", "D", "E"]


def test_neighbours_in_the_wrong_order_are_refused(client, cards):
    response = client.post(
        f"/api/deals/{cards['A']['id']}/move",
        json={"stage": "proposal", "before_id": cards["D"]["id"], "after_id": cards["B"]["id"]},
    )
    assert response.status_code == 400


def test_moving_a_deal_that_doesnt_exist(client):
    assert client.post("/api/deals/999/move", json={"stage": "new"}).status_code == 404


def set_position(engine, deal, position):
    with engine.begin() as conn:
        conn.execute(deals.update().where(deals.c.id == deal["id"]).values(position=position))


def positions(engine, stage):
    with engine.connect() as conn:
        return conn.execute(select(deals.c.position).where(deals.c.stage == stage)).scalars().all()


def test_a_card_can_be_dropped_between_two_tied_cards(client, cards, engine):
    # Two neighbours with the same position used to refuse every drop between them, for good.
    with engine.connect() as conn:
        b_position = conn.execute(select(deals.c.position).where(deals.c.id == cards["B"]["id"])).scalar_one()
    set_position(engine, cards["C"], b_position)
    shown = column(client, "proposal")  # tied cards are shown in id order: C (older) above B
    assert shown == ["A", "C", "B", "D", "E"]
    move(client, cards["E"], "proposal", before=cards["C"], after=cards["B"])
    assert column(client, "proposal") == ["A", "C", "E", "B", "D"]
    assert len(set(positions(engine, "proposal"))) == 5


def test_one_neighbour_never_creates_a_tie(client, cards, engine):
    # A stale board says B is last, but C sits exactly one step below it.
    with engine.connect() as conn:
        b_position = conn.execute(select(deals.c.position).where(deals.c.id == cards["B"]["id"])).scalar_one()
    set_position(engine, cards["C"], b_position + 1.0)
    move(client, cards["X"], "proposal", before=cards["B"])
    assert len(set(positions(engine, "proposal"))) == 6
    move(client, cards["A"], "proposal", after=cards["C"])
    assert len(set(positions(engine, "proposal"))) == 6
