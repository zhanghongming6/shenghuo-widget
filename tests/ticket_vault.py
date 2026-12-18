"""Run from the repository root. Never use a live vault for this test."""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
import cloud_sync

with TemporaryDirectory() as temp:
    cloud_sync.PEPPER_PATH = Path(temp) / "test-pepper"
    db = cloud_sync.CloudSyncStore(Path(temp) / "test.db")
    key = "life_hub_lottery_tickets_v1"
    phrase = "isolated test vault"
    ticket = '[{"issue":"2026123","cents":400}]'
    assert db.push(phrase, {key: ticket})[0] == 200
    assert db.push(phrase, {"life_hub_alarms_v1": "[]"}, force=True)[0] == 200
    assert db.pull(phrase)[1]["data"][key] == ticket
    assert db.push(phrase, {key: "[]"}, base_version=1, force=True)[0] == 409
    assert db.push(phrase, {key: "[]"}, base_version=2)[0] == 200
    assert db.pull(phrase)[1]["data"][key] == "[]"
    print("PASS legacy client, stale conflict, explicit deletion")
