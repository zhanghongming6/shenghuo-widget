"""Isolated walk-forward snapshots; never touches the deployed database."""
import os
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from datetime import date, timedelta

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"server"))
with TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
    os.environ["OIL_FUND_LOCK_DB"] = tmp+"/locks.db"
    import funds_news as api
    import nav_shadow as model

    store = api.fund_news_store
    pred = dict(estPct=1.6, estNav=1.016, estReady=True, confirmed=False)
    meta = dict(name="沪深300指数", code="000001", nav=1., history=[], isIndexLike=True,
                proxyMatch=("sh000300",.95,"沪深300"))
    db = store._connect_lock_db()
    day = date(2025,1,3)
    for i in range(130):
        meta["navDate"] = day.isoformat()
        day += timedelta(days=1)
        while day.weekday()>=5:
            day += timedelta(days=1)
        stamp = day.isoformat()
        phase = dict(tradeDate=stamp,phase="locked",nowTime="15:02:00")
        q = dict(sh000300=dict(quoteDate=stamp,quoteTime="15:00:00",pct=1.))
        with db:
            result = model.analyze(db,meta,q,phase,pred,[],True)
        if i<20:
            assert result["estPct"]==pred["estPct"] and not result["analysis"]["active"]
        if i==20:
            assert result["analysis"]["active"] and result["estPct"]==.95
            assert "20期回归" not in result["analysis"]["weights"]
        meta["history"].append(dict(date=stamp,dayPct=.95,nav=1.0095))
    assert set(result["analysis"]["exposures"])=={"20","60","120"}
    official = dict(pred,confirmed=True,estPct=.95,estNav=1.0095)
    with db:
        settled = model.analyze(db,meta,{},phase,official,[],True)
    assert all(settled[k]==v for k,v in official.items())
    assert settled["analysis"]["windows"][-1]["new"]["n"]==90
    assert db.execute("SELECT count(*) FROM nav_shadow").fetchone()[0]==130
    assert settled["analysis"]["series"][-1]["old"]==1.6
    for name in ["海外QDII","恒生科技","货币基金"]:
        assert "reason" in model.build(dict(meta,name=name),q,phase,[],1)
    assert not model.fresh(dict(q["sh000300"],quoteDate=""),phase)
    assert not model.fresh(dict(q["sh000300"],quoteTime="14:30:00"),phase)
    assert not model.build(meta,{},phase,[],0)["usable"]
    assert not model.analyze(db,dict(meta,code="000002",navDate="2020-01-01"),q,phase,pred,[])["estReady"]
    assert db.execute("SELECT count(*) FROM nav_shadow").fetchone()[0]==130
    with db:
        db.execute("UPDATE nav_shadow SET actual=-3 WHERE day IN (SELECT day FROM nav_shadow ORDER BY day DESC LIMIT 5)")
    next_day = day+timedelta(days=1)
    while next_day.weekday()>=5:
        next_day += timedelta(days=1)
    later = dict(phase,tradeDate=next_day.isoformat())
    q["sh000300"]["quoteDate"] = later["tradeDate"]
    with db:
        shifted = model.analyze(db,dict(meta,navDate=stamp,history=[]),q,later,pred,[])
    assert shifted["analysis"]["drift"] and not shifted["analysis"]["active"]
    lunch = dict(phase,phase="lunch_break",nowTime="11:39:44")
    def fresh_at(stamp, at=lunch):
        return model.fresh(dict(quoteDate=at["tradeDate"],quoteTime=stamp,pct=.5),at)
    assert fresh_at("11:39:21") and fresh_at("11:30:00")
    assert not fresh_at("12:40:00") and not fresh_at("11:10:00")
    assert fresh_at("11:30:00",dict(lunch,phase="trading",nowTime="13:02:00"))
    assert not fresh_at("11:30:00",dict(lunch,phase="trading",nowTime="13:11:00"))
    db.close()
    print("PASS: 130 snapshots, frozen baseline, gated activation, official priority, stale inputs")
