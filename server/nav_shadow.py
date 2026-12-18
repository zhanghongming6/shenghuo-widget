"""Walk-forward NAV estimates. Only immutable pre-publication snapshots are scored."""
import json
import math
import re
from datetime import date, timedelta
from statistics import mean, median

FACTORS = {"sh000300": "沪深300", "sh000905": "中证500", "sz399006": "创业板",
           "sh000852": "中证1000", "sh000016": "上证50", "sh512480": "半导体",
           "sh512170": "医疗", "sz399997": "白酒", "sh512880": "证券",
           "sh518880": "黄金ETF", "sh511010": "国债ETF"}
SCHEMA = """
CREATE TABLE IF NOT EXISTS nav_shadow (
    code TEXT NOT NULL, day TEXT NOT NULL, captured TEXT NOT NULL,
    snapshot TEXT NOT NULL, actual REAL, nav REAL, PRIMARY KEY(code, day)
);
CREATE INDEX IF NOT EXISTS nav_shadow_day ON nav_shadow(day);
"""


def valid(x):
    return isinstance(x, (int, float)) and math.isfinite(x)


def fresh(q, phase):
    if not q or q.get("quoteDate") != phase["tradeDate"] or not valid(q.get("pct")):
        return False
    stamp = q.get("quoteTime", "")
    if not re.fullmatch(r"\d\d:\d\d:\d\d", stamp):
        return False
    if phase["phase"] == "locked":
        return "15:00:00" <= stamp <= "23:59:59"
    def mins(t):
        return int(t[:2])*60 + int(t[3:5])
    now = phase["nowTime"]
    # Some feeds keep timestamping during the break, others freeze at 11:30.
    # Count trading minutes only, without accepting timestamps from the future.
    def trading_minutes(t):
        minute = mins(t)
        return minute - min(90, max(0, minute - 690))
    return ("09:30:00" <= stamp and mins(stamp) <= mins(now)+1
            and trading_minutes(now)-trading_minutes(stamp) <= 10)


def fit(rows, factors, size):
    """Nonnegative, ridge-regularized style exposures, fitted on earlier dates only."""
    if len(rows) < size:
        return {}, None
    data = rows[-size:]
    keys = [k for k in factors if all(k in r["factors"] for r in data)]
    if not keys:
        return {}, None
    residual = [r["actual"] for r in data]
    weights = dict.fromkeys(keys, 0.)
    for _ in range(12):
        for key in keys:
            x = [r["factors"][key] for r in data]
            old = weights[key]
            coef = sum(a*(b+a*old) for a,b in zip(x,residual))/(sum(a*a for a in x)+size*.08)
            weights[key] = max(0., min(1., coef))
            residual = [b+a*(old-weights[key]) for a,b in zip(x,residual)]
    scale = max(1.,sum(weights.values()))
    weights = {k: v/scale for k,v in weights.items() if v > .001}
    return weights, sum(factors[k]*v for k,v in weights.items()) if weights else None


def scores(rows, key, size):
    paired = [r for r in rows[-size:] if valid(r.get(key))]
    if not paired:
        return {"n": 0}
    errors = [r[key]-r["actual"] for r in paired]
    return {"n": len(errors), "mae": round(mean(map(abs,errors)),4),
            "bias": round(mean(errors),4),
            "direction": round(100*mean((r[key] > 0) == (r["actual"] > 0)
                                       and (r[key] < 0) == (r["actual"] < 0) for r in paired),1)}


def build(meta, quotes, phase, rows, old):
    name = meta["name"]
    if re.search("QDII|恒生|港股|海外|全球|纳斯达克|纳指|标普|日经|中概|美股|香港|美元|沪港深|亚洲|越南|印度",name,re.I):
        return {"reason":"跨市场估值日及汇率待核对，等待官方净值"}
    if re.search("货币|现金管理", name):
        return {"reason":"货币基金请参考万份收益"}
    fixed = bool(re.search("债|存单|短融",name))
    gold = "黄金" in name or "上海金" in name
    q = {k:v["pct"] for k,v in quotes.items() if fresh(v, phase)}
    permitted = ["sh511010"] if fixed else ["sh518880"] if gold else list(FACTORS)[:-2]
    factors = {k:q[k] for k in permitted if k in q}
    picks = {}
    holdings = meta.get("holdingsMeta") or []
    total = sum(h["weight"] for h in holdings if valid(h.get("weight")))
    covered = [(q[h["qcode"]],h["weight"]) for h in holdings
               if h["qcode"] in q and valid(h.get("weight")) and h["weight"]>0]
    coverage = sum(w for _,w in covered)
    proxy = meta.get("proxyMatch")
    sector = meta.get("sectorMatch")
    ratio = meta.get("stockRatio")
    exposure = min(1,max(0,ratio/100)) if valid(ratio) else None
    if fixed or gold:
        if factors:
            picks["债券参考" if fixed else "黄金参考"] = next(iter(factors.values()))
    else:
        if proxy and proxy[0] in q:
            picks["指数参考" if meta.get("isIndexLike") else "行业参考"] = q[proxy[0]] * proxy[1]
        if sector and not proxy and sector[0] in q:
            picks["行业参考"] = q[sector[0]] * (exposure if exposure is not None else sector[1])
        if coverage and coverage >= total*.8 and meta.get("hasExactWeights"):
            known = sum(x*w for x,w in covered)/100
            if exposure is not None and exposure >= coverage/100 and "sh000300" in factors:
                picks["持仓与市场"] = known + (exposure-coverage/100)*factors["sh000300"]
            elif coverage >= 75:
                picks["已披露持仓"] = known
    exposures = {}
    for size in (20,60,120):
        w, value = fit(rows,factors,size)
        if value is not None:
            exposures[str(size)] = {FACTORS[k]:round(v*100,1) for k,v in w.items()}
            picks[f"{size}期回归"] = value
    # Use only prior out-of-sample residuals. Shrink sparse models toward the median.
    quality = {}
    established = {k for k in picks if sum(k in r["models"] for r in rows[-30:]) >= 5}
    for key in picks:
        if established and key not in established:
            continue
        errors = [abs(r["models"][key]-r["actual"]) for r in rows[-30:] if key in r["models"]]
        quality[key] = 1/(.08+(sum(errors)+5*.5)/(len(errors)+5))
    weights = {k:v/sum(quality.values()) for k,v in quality.items()}
    raw = sum(weights[k]*picks[k] for k in weights) if weights else None
    bias = [r["actual"]-r["raw"] for r in rows[-20:] if valid(r.get("raw"))]
    correction = max(-.3,min(.3,median(bias)*.5)) if len(bias)>=10 else 0.
    original_valid = (proxy[0] in q if proxy else coverage >= total*.8 and coverage>0)
    return {"established":bool(established),"old":old,"raw":raw,"candidate":round(raw+correction,4) if picks else None,
            "usable":bool(original_valid),
            "base":meta["nav"],"models":picks,"weights":weights,"factors":factors,
            "coverage":round(coverage,1) if meta.get("hasExactWeights") else None,
            "exposures":exposures,"correction":round(correction,4),
            "reason":"" if picks else "可用行情或持仓覆盖不足"}


def analyze(db, meta, quotes, phase, pred, holidays, detail=False):
    code, day = meta["code"],phase["tradeDate"]
    history = {p["date"]:p for p in meta.get("history",[]) if p["date"]<=day}
    records = db.execute("SELECT day,snapshot,actual,nav FROM nav_shadow WHERE code=? AND day<=? ORDER BY day DESC LIMIT 400",
                         (code,day)).fetchall()
    rows, frozen = [], None
    updates = []
    for when, snap, actual, nav in reversed(records):
        rec = json.loads(snap)
        pt = history.get(when)
        if pt and valid(pt.get("dayPct")) and pt.get("returnKnown",True) and pt["nav"]>0:
            if (actual,nav) != (pt["dayPct"],pt["nav"]):
                actual,nav = pt["dayPct"],pt["nav"]
                updates.append((actual,nav,code,when))
        if when == day:
            frozen = rec
        if actual is not None:
            rows.append(dict(rec,day=when,actual=actual,nav=nav))
    if updates:
        db.executemany("UPDATE nav_shadow SET actual=?,nav=? WHERE code=? AND day=?",updates)
    past = [r for r in rows if r["day"]<day]
    previous = date.fromisoformat(day)-timedelta(days=1)
    while previous.weekday()>=5 or previous.isoformat() in holidays:
        previous -= timedelta(days=1)
    old = pred.get("estPct")
    live = phase["phase"] in ("trading","lunch_break","locked") and not pred.get("confirmed")
    if frozen:
        snap = frozen
    elif not live:
        snap = {"reason":"暂无当日收盘样本"}
    elif meta["navDate"] != previous.isoformat() or not meta["nav"]:
        snap = {"reason":"基准净值日期未对齐"}
    else:
        snap = build(meta,quotes,phase,past,old)
        if (phase["phase"]=="locked" and valid(old) and "factors" in snap
                and (snap["factors"] or snap["models"]) and day not in history):
            db.execute("INSERT OR IGNORE INTO nav_shadow(code,day,captured,snapshot) VALUES(?,?,?,?)",
                       (code,day,phase["nowTime"],json.dumps(snap,ensure_ascii=False)))
            snap = json.loads(db.execute("SELECT snapshot FROM nav_shadow WHERE code=? AND day=?",(code,day)).fetchone()[0])
            db.execute("DELETE FROM nav_shadow WHERE day<?",((date.fromisoformat(day)-timedelta(days=550)).isoformat(),))
    paired = [r for r in past[-30:] if valid(r.get("candidate")) and valid(r.get("old"))]
    baseline, trial = scores(paired,"old",30),scores(paired,"candidate",30)
    errors = [abs(r["candidate"]-r["actual"]) for r in paired]
    drift = len(errors)>=20 and mean(errors[-5:]) > max(.35,2*mean(errors[:-5]))
    # Require both a sustained gain and a non-regressing recent week.
    passed = (len(paired)>=20 and trial["mae"] < .95*baseline["mae"] and
              scores(paired,"candidate",7)["mae"] <= scores(paired,"old",7)["mae"] and not drift)
    candidate = snap.get("candidate")
    active = bool(live and passed and snap.get("established") and valid(candidate) and pred.get("estReady"))
    radius = sorted(errors)[math.ceil(.9*len(errors))-1] if len(errors)>=20 else None
    confidence = ("待验证" if radius is None or candidate is None else "低" if drift or radius>.6
                  else "高" if radius<=.2 else "中")
    report = {"candidate":candidate,"legacy":snap.get("old",old if live else pred.get("lockedEstPct")),
              "active":active,"passed":passed,"confidence":confidence,"drift":drift,
              "reason":snap.get("reason",""),"samples":len(paired),"radius":radius}
    if detail:
        report.update(coverage=snap.get("coverage"),exposures=snap.get("exposures",{}),
                      weights=snap.get("weights",{}),correction=snap.get("correction"),
                      windows=[{"size":n,"old":scores(rows,"old",n),"new":scores(rows,"candidate",n)}
                               for n in (7,30,90)],
                      series=[{k:r.get(k) for k in ("day","old","candidate","actual","base","nav")} for r in rows[-90:]],
                      ranking=sorted([dict(name=k,**scores([dict(r,model=r["models"].get(k)) for r in rows[-30:]],"model",30))
                                      for k in {k for r in rows[-30:] for k in r["models"]}],key=lambda r:r["mae"]))
    report["unavailable"] = live and not active and not snap.get("usable")
    if report["unavailable"] and not report["reason"]:
        report["reason"] = "原行情未就绪，校准模型尚未通过验证"
    result = dict(pred,analysis=report)
    if report["unavailable"]:
        result.update(estReady=False,estPct=None,estNav=None,estMethod=report["reason"],phaseBadge="待确认")
    if active:
        result.update(estPct=round(candidate,2),estNav=round(snap["base"]*(1+candidate/100),4),
                      estMethod="校准估值 · 近30期同日对照通过")
    return result
