"""Single warm PaddleOCR worker. Only accepts small JPEG bodies over loopback."""
import io
import json
import re
import threading
import time
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

LIMIT = 1048576
SLOT = threading.BoundedSemaphore(1)
SIZES = {"ssq": (6, 33, 16), "dlt": (5, 35, 12)}


def lines(boxes):
    """Reassemble broken text boxes by baseline without mixing nearby rows."""
    groups = []
    for box, text, score in sorted(boxes, key=lambda item: min(p[1] for p in item[0])):
        x = min(p[0] for p in box)
        y = [p[1] for p in box]
        center, height = sum(y)/4, max(y)-min(y)
        for cy, h, parts in reversed(groups):
            if abs(center-cy) < .48 * min(height, h):
                parts.append((x, text, score))
                break
        else:
            groups.append((center, height, [(x, text, score)]))
    for _, _, parts in groups:
        yield " ".join(p[1] for p in sorted(parts)), min(p[2] for p in parts)


def extract(boxes, game):
    records = list(lines(boxes))
    text = unicodedata.normalize("NFKC", "\n".join(s for s, _ in records))
    detected = [g for g, label in (("dlt", "大乐透"), ("ssq", "双色球")) if label in text]
    if len(detected) > 1 or (detected and game not in detected):
        return {"status": "mismatch"}
    if re.search("复式|胆拖|胆码|拖码", text):
        return {"status": "local"}
    n, hi, tail = SIZES[game]
    text = re.sub(r"双色球\s*/\s*(20\d{5})\s*期",r"第\1期", text)
    issues = set(re.findall(r"(?:第|开奖期|期号|销售期)\s*:?\s*(\d{5,7})(?!\d)", text))
    pattern = r"20\d{5}" if game == "ssq" else r"\d{5}"
    issue = next(iter(issues)) if len(issues) == 1 else ""
    issue = issue if re.fullmatch(pattern, issue) else ""
    bets, uncertain = [], False
    for raw, confidence in records:
        raw = re.sub(r"^\s*[①-⑳]", "", raw)
        row = unicodedata.normalize("NFKC", raw).strip()
        row = re.sub(r"^\d{1,2}\s*[>〉]\s*", "", row)
        row = re.sub(r"^红区\s*", "", row)
        row = re.sub(r"\s*[-+—]?\s*蓝区\s*", "+", row)
        row = re.sub(r"^(?:[A-J][.:、]?|\(\d\)|\d[、:)])\s*", "", row)
        row = re.sub(r"\s*\(\d{1,3}\)$", "", row)
        if not re.fullmatch(r"[\d +|/—–\-.,]+", row) or len(re.findall(r"\d", row)) < 10:
            continue
        parts = re.split(r"[+|/—–\-]", row)
        zones = [re.sub(r"[ ,.]", "", part) for part in parts]
        digits = "".join(zones)
        if len(digits) != 14 or len(parts) > 2 or (len(parts)==2 and len(zones[0])!=2*n):
            uncertain = True
            continue
        nums = [int(digits[i:i+2]) for i in range(0,14,2)]
        front, back = nums[:n], nums[n:]
        if (front != sorted(set(front)) or back != sorted(set(back)) or
                min(nums)<1 or front[-1]>hi or back[-1]>tail or confidence<.90):
            uncertain = True
            continue
        if len(parts)==1 or confidence<.97:
            uncertain = True
        bets.append(" ".join(f"{v:02d}" for v in front)+" + "+" ".join(f"{v:02d}" for v in back))
    expected = re.search(r"(\d{1,2})\s*注", text)
    if expected and int(expected[1])!=len(bets):
        uncertain = True
    return {"status":"review" if bets else "local", "game":game, "issue":issue,
            "bets":bets, "partial":uncertain or not detected or not issue}


def recognize(blob, engine, game):
    import cv2
    import numpy as np
    from PIL import Image
    with Image.open(io.BytesIO(blob), formats=["JPEG"]) as im:
        if min(im.size)<100 or max(im.size)>1800 or im.width*im.height>2500000:
            raise ValueError("dimensions")
        im.load()
        rgb = np.asarray(im.convert("RGB"))
    # Thermally printed numbers are dark in the red channel; red stamps fade.
    plane = rgb[:, :, 0]
    image = cv2.cvtColor(plane, cv2.COLOR_GRAY2BGR)
    boxes, _ = engine(image, use_cls=False)
    return extract(boxes or [], game)


def load_engine():
    import cv2
    import numpy as np
    from rapidocr_onnxruntime import RapidOCR
    cv2.setNumThreads(1)
    engine = RapidOCR(intra_op_num_threads=2, inter_op_num_threads=1,
                      use_cls=False, max_side_len=1000, det_limit_type='max', det_limit_side_len=608, text_score=.45)
    engine(np.full((320, 320, 3),255,dtype=np.uint8),use_cls=False)
    return engine


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, data):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        self.connection.settimeout(4)
        game = self.headers.get("X-Ticket-Game")
        length = self.headers.get("Content-Length","")
        if (self.path!="/scan" or game not in SIZES or self.headers.get("Transfer-Encoding")
                or self.headers.get_content_type()!="image/jpeg" or not re.fullmatch(r"\d{1,7}",length)
                or not 1<=int(length)<=LIMIT):
            return self.reply(400,{"status":"invalid"})
        if not SLOT.acquire(False):
            return self.reply(503,{"status":"busy"})
        try:
            started = time.monotonic()
            data = self.rfile.read(int(length))
            if len(data)!=int(length):
                raise ValueError("truncated")
            result = recognize(data,self.server.engine,game)
            result["ms"] = round((time.monotonic()-started)*1000)
        except Exception:
            return self.reply(422,{"status":"local"})
        finally:
            SLOT.release()
        self.reply(200,result)


if __name__=="__main__":
    server = ThreadingHTTPServer(("127.0.0.1",8797), Handler)
    server.engine = load_engine()
    server.serve_forever()
