"""What a stage change does, from the board or the form (R-RULE-01 to R-RULE-04, C4, C7, C8)."""

from datetime import timedelta

import pytest

from accountable import config


@pytest.fixture
def deal(make):
    org = make.org("Acme")
    jane = make.contact(org, "Jane")
    return make.deal(org, "Renewal", contact=jane, close_date="2027-01-20")


def move(client, deal, stage):
    response = client.post(f"/api/deals/{deal['id']}/move", json={"stage": stage})
    assert response.status_code == 200, response.text
    return response.json()


def edit(client, deal, **body):
    response = client.patch(f"/api/deals/{deal['id']}", json=body)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.mark.parametrize("stage, probability", [("qualified", 25), ("proposal", 50), ("negotiation", 75),
                                                ("won", 100), ("lost", 0)])
def test_new_stage_sets_usual_probability(client, deal, stage, probability):
    assert move(client, deal, stage)["probability"] == probability


def test_same_on_the_form(client, deal):
    assert edit(client, deal, stage="proposal")["probability"] == 50


def test_probability_sent_with_the_stage_change_is_kept(client, deal):
    updated = edit(client, deal, stage="proposal", probability=60)
    assert updated["stage"] == "proposal" and updated["probability"] == 60


def test_hand_set_probability_stays_until_the_stage_changes(client, deal):
    edit(client, deal, probability=33)
    assert edit(client, deal, name="Renewal 2027")["probability"] == 33
    assert edit(client, deal, stage="new", probability=33)["probability"] == 33  # same stage: nothing changes
    assert move(client, deal, "qualified")["probability"] == 25


def test_won_and_lost_set_close_date_to_today(client, deal):
    today = config.today().isoformat()
    assert move(client, deal, "won")["close_date"] == today
    edit(client, deal, close_date="2026-11-01")
    assert move(client, deal, "lost")["close_date"] == today


def test_close_date_can_still_be_edited_after_winning(client, deal):
    move(client, deal, "won")
    assert edit(client, deal, close_date="2026-11-30")["close_date"] == "2026-11-30"


def test_form_can_close_with_a_different_date(client, deal):
    updated = edit(client, deal, stage="won", close_date="2026-11-28")
    assert updated["close_date"] == "2026-11-28"
    other = edit(client, {"id": deal["id"]}, stage="new")
    assert edit(client, other, stage="lost", close_date=other["close_date"])["close_date"] == config.today().isoformat()


def test_reopening_keeps_the_close_date(client, deal):
    move(client, deal, "won")
    config.set_now(config.now() + timedelta(days=3))
    reopened = move(client, deal, "negotiation")
    assert reopened["close_date"] == (config.today() - timedelta(days=3)).isoformat()
    assert reopened["is_late"] is True


def test_furthest_stage_goes_up_but_never_down(client, deal):
    assert move(client, deal, "proposal")["furthest_stage"] == "proposal"
    assert move(client, deal, "qualified")["furthest_stage"] == "proposal"
    assert move(client, deal, "negotiation")["furthest_stage"] == "negotiation"
    assert move(client, deal, "lost")["furthest_stage"] == "negotiation"
    assert move(client, deal, "new")["furthest_stage"] == "negotiation"


def test_form_edit_updates_furthest_stage_too(client, deal):
    assert edit(client, deal, stage="negotiation")["furthest_stage"] == "negotiation"


def test_stage_change_writes_a_timeline_entry(client, deal):
    move(client, deal, "proposal")
    edit(client, deal, stage="negotiation")
    timeline = client.get(f"/api/deals/{deal['id']}").json()["timeline"]
    assert [a["description"] for a in timeline] == ["Moved from Proposal to Negotiation", "Moved from New to Proposal"]
    entry = timeline[0]
    assert entry["type"] == "stage_change" and entry["editable"] is False
    assert (entry["from_stage"], entry["to_stage"]) == ("proposal", "negotiation")
    assert entry["deal_id"] == deal["id"] and entry["contact_id"] == deal["contact_id"]
    assert entry["occurred_at"].startswith("2026-12-02T15:00:00")
    # It shows in the contact's timeline too.
    contact_timeline = client.get(f"/api/contacts/{deal['contact_id']}").json()["timeline"]
    assert contact_timeline[0]["description"] == "Moved from Proposal to Negotiation"


def test_no_entry_when_the_stage_stays_the_same(client, deal):
    edit(client, deal, name="Other name")
    move(client, deal, "new")
    assert client.get(f"/api/deals/{deal['id']}").json()["timeline"] == []


def test_deal_without_main_contact_gets_an_entry_on_the_deal_only(client, make):
    deal = make.deal(make.org())
    move(client, deal, "won")
    entry = client.get(f"/api/deals/{deal['id']}").json()["timeline"][0]
    assert entry["description"] == "Moved from New to Won" and entry["contact_id"] is None
