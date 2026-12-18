"""Read a human-labelled JSONL manifest from stdin. Do not cache photos or print numbers."""
import hashlib
import json
import math
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"server"))
from ticket_ocr import load_engine, recognize


def main():
    from PIL import Image, ImageOps
    import io
    engine = load_engine()
    seen = set()
    durations = []
    correct = refused = incorrect = errors = 0
    for idx, line in enumerate(sys.stdin,1):
        case = json.loads(line)
        assert case["game"] in ("ssq","dlt") and case["issue"] and case["bets"]
        assert case["url"].startswith("https://")
        try:
            with urllib.request.urlopen(case["url"], timeout=10) as res:
                raw = res.read(12_000_001)
            if len(raw)>12_000_000:
                raise ValueError()
            digest = hashlib.sha256(raw).digest()
            truth = (case["game"],case["issue"],tuple(case["bets"]))
            if digest in seen or truth in seen:
                print(idx,"duplicate excluded")
                continue
            with Image.open(io.BytesIO(raw)) as image:
                if image.width*image.height>32_000_000:
                    raise ValueError()
                photo=ImageOps.exif_transpose(image).convert("RGB")
                photo.thumbnail((1500,1500))
                jpeg=io.BytesIO()
                photo.save(jpeg,"JPEG",quality=88)
            start=time.perf_counter()
            result=recognize(jpeg.getvalue(),engine,case["game"])
            durations.append(time.perf_counter()-start)
            seen.update([digest,truth])
            if not result.get("bets"):
                refused+=1
            elif result.get("issue")==case["issue"] and result["bets"]==case["bets"]:
                correct+=1
            else:
                incorrect+=1
                print(idx,"incorrect")
        except Exception:
            errors+=1
            print(idx,"error")
    durations.sort()
    n=len(durations)
    print(dict(tested=n,correct=correct,wrong=incorrect,rejected=refused,errors=errors,
               p95_seconds=durations[math.ceil(n*.95)-1] if n else None))
    if n<100 or errors or incorrect or correct/n<.98 or durations[math.ceil(n*.95)-1]>2:
        raise SystemExit("Not ready for release")


if __name__=="__main__":
    main()
