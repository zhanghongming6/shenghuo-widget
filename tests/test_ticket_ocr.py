import sys
from pathlib import Path
from unittest import TestCase, main

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"server"))
from ticket_ocr import extract


def scan(g,*items):
    boxes = []
    for i, value in enumerate(items):
        for j, part in enumerate(value.split("|")):
            x, y = 200*j, 30*i
            boxes.append(([[x,y],[x+180,y],[x+180,y+20],[x,y+20]],part,.99))
    return extract(list(reversed(boxes)),g)


class Receipt(TestCase):
    def test_dlt(self):
        r=scan("dlt","超级大乐透","第26005期","① 04 18 25 26 32|+|10 12","②0204162335+0611")
        self.assertEqual(r["issue"],"26005")
        self.assertEqual(r["bets"],["04 18 25 26 32 + 10 12","02 04 16 23 35 + 06 11"])

    def test_ssq(self):
        r=scan("ssq","双色球","A.03 05 09 13 26 29-12(1)","开奖期:2025134 25-11-20","兑奖码 secret")
        self.assertEqual(r["issue"],"2025134")
        self.assertEqual(r["bets"],["03 05 09 13 26 29 + 12"])
        self.assertNotIn("secret",str(r))

    def test_rejected(self):
        for line in ["01 03 03 06 07+01 02","01 03 07 08 36+01 02","17040001402824","01 03 06 07 08+01 13"]:
            self.assertEqual(scan("dlt",line)["status"],"local")
        self.assertEqual(scan("ssq","超级大乐透")["status"],"mismatch")
        self.assertEqual(scan("dlt","复式")["status"],"local")

    def test_missing(self):
        r=scan("ssq","双色球 第20264期","03 05 09 13 26 29 12","2注")
        self.assertTrue(r["partial"])
        self.assertFalse(r["issue"])


if __name__=="__main__":
    main()
