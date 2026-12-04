"""The board (R-API-09, R-API-11, R-RULE-06)."""

from datetime import timedelta

from accountable import config


def board(client):
    return client.get("/api/pipeline").json()


def col(data, stage):
    return next(c for c in data["columns"] if c["stage"] == stage)


def test_six_columns_in_stage_order(client):
    assert [c["stage"] for c in board(client)["columns"]] == ["new", "qualified", "proposal", "negotiation", "won",
                                                              "lost"]


def test_open_deals_and_only_won_lost_closed_in_the_last_30_days(client, make):
    org = make.org()
    today = config.today()
    make.deal(org, "Open", stage="qualified")
    make.deal(org, "Won today", stage="won")
    make.deal(org, "Won 29 days ago", stage="won", close_date=(today - timedelta(days=29)).isoformat())
    make.deal(org, "Won 30 days ago", stage="won", close_date=(today - timedelta(days=30)).isoformat())
    make.deal(org, "Lost 10 days ago", stage="lost", close_date=(today - timedelta(days=10)).isoformat())
    make.deal(org, "Lost last year", stage="lost", close_date="2025-11-01")
    data = board(client)
    assert [d["name"] for d in col(data, "qualified")["deals"]] == ["Open"]
    assert [d["name"] for d in col(data, "won")["deals"]] == ["Won 29 days ago", "Won today"]  # newest on top
    assert [d["name"] for d in col(data, "lost")["deals"]] == ["Lost 10 days ago"]
    # Older closed deals are still in the Deals table.
    assert client.get("/api/deals?stage=won").json()["total"] == 3


def test_cards_in_position_order(client, make):
    org = make.org()
    for name in ("C", "B", "A"):
        make.deal(org, name)
    assert [d["name"] for d in col(board(client), "new")["deals"]] == ["A", "B", "C"]


def test_column_and_board_totals(client, make):
    org = make.org()
    jane = make.contact(org, "Jane Doe")
    make.deal(org, "N1", value=1_000_000, contact=jane)  # 10% → 100,000
    make.deal(org, "N2", value=500_000, probability=20)  # 100,000
    make.deal(org, "P1", value=2_000_000, stage="proposal")  # 1,000,000
    make.deal(org, "W1", value=9_900_000, stage="won")
    data = board(client)
    new = col(data, "new")
    assert (new["count"], new["value"], new["expected"]) == (2, 1_500_000, 200_000)
    assert (col(data, "proposal")["value"], col(data, "proposal")["expected"]) == (2_000_000, 1_000_000)
    assert col(data, "qualified") | {"deals": []} == {"stage": "qualified", "count": 0, "value": 0, "expected": 0,
                                                      "deals": []}
    assert col(data, "won")["value"] == 9_900_000
    # Board totals are for open deals only.
    assert data["totals"] == {"count": 3, "value": 3_500_000, "expected": 1_200_000, "late": 0}


def test_cards_have_what_they_show(client, make):
    org = make.org("Acme")
    jane = make.contact(org, "Jane Doe")
    make.deal(org, "Renewal", contact=jane, close_date="2026-11-20")
    card = col(board(client), "new")["deals"][0]
    assert card["organization_name"] == "Acme" and card["contact_name"] == "Jane Doe"
    assert card["is_late"] is True and card["close_date"] == "2026-11-20"
    assert board(client)["totals"]["late"] == 1


def test_new_deal_created_with_a_stage_goes_to_the_top_of_that_column(client, make):
    org = make.org()
    for name in ("Second", "First"):
        make.deal(org, name, stage="negotiation")
    client.post(f"/api/deals/{make.deal(org, 'Moved')['id']}/move", json={"stage": "negotiation"})
    added = make.deal(org, "Added from the column", stage="negotiation")
    assert added["stage"] == "negotiation" and added["probability"] == 75
    assert col(board(client), "negotiation")["deals"][0]["name"] == "Added from the column"


def test_stage_change_from_the_form_goes_to_the_top_of_the_new_column(client, make):
    org = make.org()
    make.deal(org, "Already there", stage="proposal")
    deal = make.deal(org, "Edited")
    client.patch(f"/api/deals/{deal['id']}", json={"stage": "proposal"})
    assert col(board(client), "proposal")["deals"][0]["name"] == "Edited"
