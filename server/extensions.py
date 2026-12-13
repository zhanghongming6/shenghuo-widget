#!/usr/bin/env python3
"""
Extended data & fetchers for Life & Market Pulse Hub:
  - Real-time Weather + 24h Hourly + 7d Daily + AQI (Open-Meteo, supports 300+ CN cities)
  - Daily Quote + Live Hitokoto randomizer
  - Daily High-Rated Movie Recommendation + Historical Archive (32 classics)
Zero third-party dependencies (Python 3.11 stdlib only).
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import logging
import random
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

log = logging.getLogger("oil-price")
CN_TZ = timezone(timedelta(hours=8))
BASE_DIR = Path(__file__).resolve().parent
MOVIES_MEDIA_FILE = BASE_DIR / "movies_media.json"
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

# Fast built-in coordinates for major Chinese cities (others auto-resolved via Open-Meteo Geocoding)
CITY_COORDS: dict[str, tuple[float, float]] = {
    "济南": (36.6512, 117.1201), "青岛": (36.0671, 120.3826), "烟台": (37.4638, 121.4479),
    "潍坊": (36.7069, 119.1618), "临沂": (35.1047, 118.3564), "济宁": (35.4149, 116.5871),
    "淄博": (36.8135, 118.0550), "威海": (37.5131, 122.1204), "泰安": (36.2003, 117.0876),
    "北京": (39.9042, 116.4074), "上海": (31.2304, 121.4737), "天津": (39.0842, 117.2009),
    "重庆": (29.5630, 106.5516), "广州": (23.1291, 113.2644), "深圳": (22.5431, 114.0579),
    "杭州": (30.2741, 120.1551), "南京": (32.0603, 118.7969), "苏州": (31.2990, 120.5853),
    "成都": (30.5728, 104.0668), "武汉": (30.5928, 114.3055), "郑州": (34.7466, 113.6253),
    "西安": (34.3416, 108.9398), "长沙": (28.2282, 112.9388), "合肥": (31.8206, 117.2272),
    "福州": (26.0745, 119.2965), "厦门": (24.4798, 118.0894), "沈阳": (41.8057, 123.4315),
    "大连": (38.9140, 121.6147), "哈尔滨": (45.8038, 126.5350), "长春": (43.8171, 125.3235),
    "石家庄": (38.0428, 114.5149), "太原": (37.8706, 112.5489), "南昌": (28.6820, 115.8579),
    "昆明": (25.0389, 102.7183), "贵阳": (26.6470, 106.6302), "南宁": (22.8170, 108.3665),
    "海口": (20.0440, 110.1999), "三亚": (18.2528, 109.5119), "兰州": (36.0611, 103.8343),
    "乌鲁木齐": (43.8256, 87.6168), "呼和浩特": (40.8414, 111.7519), "银川": (38.4872, 106.2309),
    "西宁": (36.6171, 101.7782), "拉萨": (29.6500, 91.1000), "宁波": (29.8683, 121.5440),
    "无锡": (31.4912, 120.3119), "东莞": (23.0207, 113.7518), "佛山": (23.0215, 113.1214),
}

WMO_WEATHER: dict[int, tuple[str, str]] = {
    0: ("晴", "sun"),
    1: ("大部晴朗", "sun"),
    2: ("多云", "cloud-sun"),
    3: ("阴", "cloud"),
    45: ("雾", "fog"),
    48: ("冻雾", "fog"),
    51: ("毛毛雨", "drizzle"),
    53: ("小雨", "drizzle"),
    55: ("绵绵细雨", "rain"),
    56: ("冻毛毛雨", "sleet"),
    57: ("冻雨", "sleet"),
    61: ("小雨", "rain"),
    63: ("中雨", "rain"),
    65: ("大雨", "rain-heavy"),
    66: ("轻度冻雨", "sleet"),
    67: ("冻雨", "sleet"),
    71: ("小雪", "snow"),
    73: ("中雪", "snow"),
    75: ("大雪", "snow"),
    77: ("雪粒", "snow"),
    80: ("阵雨", "rain"),
    81: ("中阵雨", "rain"),
    82: ("强阵雨", "rain-heavy"),
    85: ("小阵雪", "snow"),
    86: ("强阵雪", "snow"),
    95: ("雷阵雨", "storm"),
    96: ("雷雨伴冰雹", "storm"),
    99: ("强雷暴冰雹", "storm"),
}

FALLBACK_QUOTES: list[dict[str, str]] = [
    {"text": "种一棵树最好的时间是十年前，其次是现在。", "en": "The best time to plant a tree was 20 years ago. The second best time is now.", "author": "丹比萨·莫约", "source": "《援助的死亡》"},
    {"text": "所谓自由，不是随心所欲，而是自我主宰。", "en": "Freedom is not the absence of commitments, but the ability to choose.", "author": "伊曼努尔·康德", "source": "哲学随笔"},
    {"text": "顺境中要保持清醒，逆境中要守住沉静。", "en": "Remember to keep the mind calm in difficult moments.", "author": "贺拉斯", "source": "《颂歌集》"},
    {"text": "山高路远，看世界，也找自己。", "en": "Go far into the world, and you will also meet yourself.", "author": "佚名", "source": "生活拾光"},
    {"text": "把时间分给睡眠、书籍、运动与真正重要的人。", "en": "Invest your days in rest, reading, movement, and the people who matter.", "author": "生活晴雨表", "source": "每日小记"},
    {"text": "慢一点没有关系，只要方向对了，每一步都算数。", "en": "It does not matter how slowly you go as long as you do not stop.", "author": "孔子", "source": "《论语》"},
    {"text": "凡是过去，皆为序章。", "en": "What's past is prologue.", "author": "莎士比亚", "source": "《暴风雨》"},
    {"text": "生活不是等待暴风雨过去，而是学会在雨中起舞。", "en": "Life isn't about waiting for the storm to pass; it's about learning to dance in the rain.", "author": "薇薇安·格林", "source": "随笔"},
    {"text": "行到水穷处，坐看云起时。", "en": "Walk to where the water ends, and sit to watch the clouds rise.", "author": "王维", "source": "《终南别业》"},
    {"text": "热爱可抵岁月漫长。", "en": "Passion outlasts the longest years.", "author": "佚名", "source": "人间散记"},
    {"text": "知足且上进，温柔而坚定。", "en": "Content yet aspiring, gentle yet resolute.", "author": "佚名", "source": "每日箴言"},
    {"text": "星光不问赶路人，时光不负有心人。", "en": "Starlight never questions the traveler; time never fails the devoted.", "author": "大冰", "source": "随笔"},
]

# 32 Timeless High-Rated Classics (Douban 8.7 - 9.7)
CURATED_MOVIES: list[dict[str, Any]] = [
    {
        "id": "shawshank", "title": "肖申克的救赎", "en": "The Shawshank Redemption",
        "year": 1994, "rating": 9.7, "country": "美国", "runtime": "142分钟",
        "genres": ["剧情", "犯罪"], "director": "弗兰克·德拉邦特", "cast": "蒂姆·罗宾斯 / 摩根·弗里曼",
        "quote": "希望是一件美好的事，也许是世间最美好的东西，而美好的事物永不消逝。",
        "reason": "豆瓣 Top250 榜首常青树。关于体制、尊严与耐心的终极寓言，每次重温都能获得面对低谷的平静力量。",
        "palette": ["#1E3A5F", "#0F172A"], "doubanId": "1292052",
    },
    {
        "id": "farewell", "title": "霸王别姬", "en": "Farewell My Concubine",
        "year": 1993, "rating": 9.6, "country": "中国香港/中国大陆", "runtime": "171分钟",
        "genres": ["剧情", "历史", "戏曲"], "director": "陈凯歌", "cast": "张国荣 / 张丰毅 / 巩俐",
        "quote": "说好了是一辈子，差一年、一个月、一天、一个时辰，都不算一辈子。",
        "reason": "华语电影难以逾越的巅峰。半个世纪的时代洪流与京剧梨园的痴绝执念交织，戏梦人生令人唏嘘。",
        "palette": ["#7F1D1D", "#290D0D"], "doubanId": "1291546",
    },
    {
        "id": "interstellar", "title": "星际穿越", "en": "Interstellar",
        "year": 2014, "rating": 9.4, "country": "美国/英国", "runtime": "169分钟",
        "genres": ["科幻", "冒险", "亲情"], "director": "克里斯托弗·诺兰", "cast": "马修·麦康纳 / 安妮·海瑟薇",
        "quote": "不要温和地走进那个良夜。",
        "reason": "硬核相对论物理与跨越五维时空的父爱共鸣，汉斯·季默的管风琴配乐将宇宙孤独感推向极致。",
        "palette": ["#1E293B", "#0C4A6E"], "doubanId": "1889243",
    },
    {
        "id": "spirited_away", "title": "千与千寻", "en": "Spirited Away",
        "year": 2001, "rating": 9.4, "country": "日本", "runtime": "125分钟",
        "genres": ["动画", "奇幻", "成长"], "director": "宫崎骏", "cast": "柊瑠美 / 入野自由",
        "quote": "不管前方的路有多苦，只要走的方向正确，都比站在原地更接近幸福。",
        "reason": "吉卜力工作室的魔幻成长史诗。用温柔的奇幻汤屋隐喻贪婪与遗忘，提醒大人永远别弄丢自己的名字。",
        "palette": ["#0F766E", "#134E4A"], "doubanId": "1291561",
    },
    {
        "id": "forrest_gump", "title": "阿甘正传", "en": "Forrest Gump",
        "year": 1994, "rating": 9.5, "country": "美国", "runtime": "142分钟",
        "genres": ["剧情", "爱情", "励志"], "director": "罗伯特·泽米吉斯", "cast": "汤姆·汉克斯 / 罗宾·怀特",
        "quote": "生活就像一盒巧克力，你永远不知道下一颗是什么味道。",
        "reason": "一根随风飘荡的羽毛串起美国半世纪风云。阿甘用纯粹的专注与善良，跑赢了聪明人算计的人生。",
        "palette": ["#92400E", "#451A03"], "doubanId": "1292720",
    },
    {
        "id": "truman_show", "title": "楚门的世界", "en": "The Truman Show",
        "year": 1998, "rating": 9.4, "country": "美国", "runtime": "103分钟",
        "genres": ["剧情", "科幻", "讽刺"], "director": "彼得·威尔", "cast": "金·凯瑞 / 劳拉·琳妮",
        "quote": "假如再也碰不见你，祝你早安、午安、晚安。",
        "reason": "二十多年前就精准预言了流量真人秀与算法茧房。当楚门撞破蓝天幕布转身鞠躬，自由有了具象模样。",
        "palette": ["#0369A1", "#1E3A8A"], "doubanId": "1292064",
    },
    {
        "id": "inception", "title": "盗梦空间", "en": "Inception",
        "year": 2010, "rating": 9.4, "country": "美国/英国", "runtime": "148分钟",
        "genres": ["科幻", "悬疑", "动作"], "director": "克里斯托弗·诺兰", "cast": "莱昂纳多·迪卡普里奥 / 约瑟夫·高登-莱维特",
        "quote": "你必须敢于做更宏大的梦，亲爱的。",
        "reason": "四层梦境同步推进、时间流速层层嵌套的商业科幻教科书，旋转陀螺的开放结局至今令人回味。",
        "palette": ["#312E81", "#111827"], "doubanId": "3541415",
    },
    {
        "id": "1900", "title": "海上钢琴师", "en": "The Legend of 1900",
        "year": 1998, "rating": 9.3, "country": "意大利", "runtime": "165分钟",
        "genres": ["剧情", "音乐"], "director": "朱塞佩·托纳多雷", "cast": "蒂姆·罗斯 / 普路特·泰勒·文斯",
        "quote": "键盘有始有终，你知道上面有八十八个键，但陆地是一艘太大的船。",
        "reason": "献给灵魂纯净者的深情诗歌。摇晃船舱里的斗琴与钢琴华尔兹，让人在喧嚣世界里听见内心的回响。",
        "palette": ["#7C2D12", "#1C1917"], "doubanId": "1292001",
    },
    {
        "id": "walle", "title": "机器人总动员", "en": "WALL·E",
        "year": 2008, "rating": 9.3, "country": "美国", "runtime": "98分钟",
        "genres": ["科幻", "动画", "爱情"], "director": "安德鲁·斯坦顿", "cast": "本·贝尔特 / 艾丽莎·奈特",
        "quote": "我不想只是生存，我想真正地生活。",
        "reason": "前四十分钟几乎没有一句台词，却用废土上孤独清扫垃圾的小机器人讲出了影史最动人的浪漫与环保警世。",
        "palette": ["#B45309", "#1E293B"], "doubanId": "2131459",
    },
    {
        "id": "3_idiots", "title": "三傻大闹宝莱坞", "en": "3 Idiots",
        "year": 2009, "rating": 9.2, "country": "印度", "runtime": "171分钟",
        "genres": ["剧情", "喜剧", "励志"], "director": "拉吉库马尔·希拉尼", "cast": "阿米尔·汗 / 马达范",
        "quote": "追求卓越，成功就会在不经意间追上你。",
        "reason": "笑着笑着就泪目的神级喜剧。痛快拆解功利教育与内卷焦虑，一句“All is well”治愈无数打工人。",
        "palette": ["#15803D", "#14532D"], "doubanId": "3793023",
    },
    {
        "id": "happyness", "title": "当幸福来敲门", "en": "The Pursuit of Happyness",
        "year": 2006, "rating": 9.2, "country": "美国", "runtime": "117分钟",
        "genres": ["剧情", "传记", "家庭"], "director": "加布里埃莱·穆奇诺", "cast": "威尔·史密斯 / 贾登·史密斯",
        "quote": "如果你有梦想，就要去捍卫它。",
        "reason": "真实人物改编。地铁站卫生间里的那一夜与最后在人群中独自鼓掌的眼泪，给每个努力谋生的人以拥抱。",
        "palette": ["#1D4ED8", "#1E293B"], "doubanId": "1849031",
    },
    {
        "id": "chorus", "title": "放牛班的春天", "en": "Les Choristes",
        "year": 2004, "rating": 9.3, "country": "法国", "runtime": "97分钟",
        "genres": ["剧情", "音乐"], "director": "克里斯托夫·巴拉蒂", "cast": "热拉尔·朱尼奥 / 让-巴蒂斯特·莫尼耶",
        "quote": "永远别说永远，总有值得尝试的事。",
        "reason": "纸飞机从窗口漫天飞出的一刻是影史最温暖的告别。音乐与耐心能点亮任何一颗被贴上标签的心。",
        "palette": ["#475569", "#1E293B"], "doubanId": "1291549",
    },
    {
        "id": "coco", "title": "寻梦环游记", "en": "Coco",
        "year": 2017, "rating": 9.1, "country": "美国", "runtime": "105分钟",
        "genres": ["动画", "奇幻", "亲情"], "director": "李·昂克里奇", "cast": "安东尼·冈萨雷斯 / 盖尔·加西亚·贝纳尔",
        "quote": "死亡不是生命的终点，遗忘才是。",
        "reason": "万寿菊铺就的绚丽亡灵桥与一曲《Remember Me》，把对亲人的思念化作世间最温柔的色彩。",
        "palette": ["#C2410C", "#4C1D95"], "doubanId": "20495023",
    },
    {
        "id": "green_book", "title": "绿皮书", "en": "Green Book",
        "year": 2018, "rating": 8.9, "country": "美国", "runtime": "130分钟",
        "genres": ["剧情", "喜剧", "公路"], "director": "彼得·法雷里", "cast": "维果·莫腾森 / 马赫沙拉·阿里",
        "quote": "世界上孤独的人都害怕迈出第一步。",
        "reason": "粗犷司机与优雅钢琴家的南方巡演公路片。在炸鸡、书信与圣诞雪夜中，偏见悄然融化为真挚友谊。",
        "palette": ["#065F46", "#1F2937"], "doubanId": "27060077",
    },
    {
        "id": "infernal_affairs", "title": "无间道", "en": "Infernal Affairs",
        "year": 2002, "rating": 9.3, "country": "中国香港", "runtime": "101分钟",
        "genres": ["犯罪", "悬疑", "警匪"], "director": "刘伟强 / 麦兆辉", "cast": "刘德华 / 梁朝伟 / 黄秋生",
        "quote": "对不起，我是警察。",
        "reason": "港片黄金时代的绝唱之一。双雄卧底天台对峙的极简张力，短短 101 分钟无一帧废戏。",
        "palette": ["#334155", "#0F172A"], "doubanId": "1307914",
    },
    {
        "id": "dying_to_survive", "title": "我不是药神", "en": "Dying to Survive",
        "year": 2018, "rating": 9.0, "country": "中国大陆", "runtime": "117分钟",
        "genres": ["剧情", "喜剧", "现实"], "director": "文牧野", "cast": "徐峥 / 王传君 / 周一围",
        "quote": "命，就是钱。",
        "reason": "难得一见的国产现实主义佳作。在荒诞与悲悯之间完成小人物的弧光，也切实推动了现实医疗改变。",
        "palette": ["#9A3412", "#27272A"], "doubanId": "26752088",
    },
    {
        "id": "let_bullets_fly", "title": "让子弹飞", "en": "Let the Bullets Fly",
        "year": 2010, "rating": 9.0, "country": "中国大陆/香港", "runtime": "132分钟",
        "genres": ["剧情", "喜剧", "动作"], "director": "姜文", "cast": "姜文 / 葛优 / 周润发",
        "quote": "站着，还把钱挣了。",
        "reason": "台词密度与讽刺隐喻拉满的华语爽片天花板，鸿门宴三大影帝飙戏至今仍是B站逐帧拉片神作。",
        "palette": ["#991B1B", "#1F2937"], "doubanId": "3742360",
    },
    {
        "id": "intouchables", "title": "触不可及", "en": "The Intouchables",
        "year": 2011, "rating": 9.3, "country": "法国", "runtime": "112分钟",
        "genres": ["剧情", "喜剧", "传记"], "director": "奥利维埃·纳卡什", "cast": "弗朗索瓦·克鲁塞 / 奥玛·希",
        "quote": "他从不怜悯我，那正是我需要的。",
        "reason": "法国现象级温暖口碑神作。跨越阶层的平等尊重，看完心情像巴黎清晨的阳光一样明朗。",
        "palette": ["#1E40AF", "#0F172A"], "doubanId": "6786002",
    },
    {
        "id": "witness", "title": "控方证人", "en": "Witness for the Prosecution",
        "year": 1957, "rating": 9.6, "country": "美国", "runtime": "116分钟",
        "genres": ["剧情", "悬疑", "犯罪"], "director": "比利·怀尔德", "cast": "泰隆·鲍华 / 玛琳·黛德丽 / 查尔斯·劳顿",
        "quote": "切勿剧透结局，让每位观众亲自享受反转的震撼。",
        "reason": "阿加莎原著改编的法庭推理巅峰。黑白影像丝毫不减魅力，结尾连环惊天反转堪称百年教科书。",
        "palette": ["#3F3F46", "#18181B"], "doubanId": "1296141",
    },
    {
        "id": "flipped", "title": "怦然心动", "en": "Flipped",
        "year": 2010, "rating": 9.1, "country": "美国", "runtime": "90分钟",
        "genres": ["剧情", "喜剧", "爱情"], "director": "罗伯·莱纳", "cast": "玛德琳·卡罗尔 / 卡兰·麦克奥利菲",
        "quote": "斯人若彩虹，遇上方知有。",
        "reason": "双视角叙事还原少年心事与成长觉醒。那棵梧桐树与外公的忠告，让人重新学会看清一个人的整体光芒。",
        "palette": ["#0D9488", "#115E59"], "doubanId": "3319755",
    },
    {
        "id": "godfather", "title": "教父", "en": "The Godfather",
        "year": 1972, "rating": 9.3, "country": "美国", "runtime": "175分钟",
        "genres": ["剧情", "犯罪"], "director": "弗朗西斯·福特·科波拉", "cast": "马龙·白兰度 / 阿尔·帕西诺",
        "quote": "花半秒钟就看透事物本质的人，和花一辈子都看不清的人，注定是截然不同的命运。",
        "reason": "影史最伟大的黑帮家族史诗，更是洞察人性、权力交接与责任担当的男人圣经。",
        "palette": ["#450A0A", "#09090B"], "doubanId": "1291841",
    },
    {
        "id": "zootopia", "title": "疯狂动物城", "en": "Zootopia",
        "year": 2016, "rating": 9.2, "country": "美国", "runtime": "109分钟",
        "genres": ["喜剧", "动画", "悬疑"], "director": "拜伦·霍华德", "cast": "金妮弗·古德温 / 杰森·贝特曼",
        "quote": "生活总会有点不顺意，我们都会犯错，但要勇敢去尝试一切。",
        "reason": "细节狂魔迪士尼的巅峰构想。在轻松爆笑的树懒桥段与狐兔探案下，藏着关于刻板印象的犀利寓言。",
        "palette": ["#EA580C", "#0F766E"], "doubanId": "25662329",
    },
    {
        "id": "parasite", "title": "寄生虫", "en": "Parasite",
        "year": 2019, "rating": 8.8, "country": "韩国", "runtime": "132分钟",
        "genres": ["剧情", "惊悚", "黑色幽默"], "director": "奉俊昊", "cast": "宋康昊 / 李善均 / 曹汝贞",
        "quote": "有计划的话，总会有意外；没有计划，反而永远不会出错。",
        "reason": "横扫奥斯卡最佳影片的亚洲奇迹。暴雨夜里楼梯向下狂奔的长镜头，把当代阶层折叠拍得触目惊心。",
        "palette": ["#14532D", "#09090B"], "doubanId": "27010768",
    },
    {
        "id": "to_live", "title": "活着", "en": "To Live",
        "year": 1994, "rating": 9.3, "country": "中国大陆", "runtime": "132分钟",
        "genres": ["剧情", "家庭", "历史"], "director": "张艺谋", "cast": "葛优 / 巩俐",
        "quote": "小鸡长大了就变成鹅，鹅长大了就变成羊，羊长大了就变成牛。",
        "reason": "余华原著与葛优巩俐的封神演绎。以皮影戏箱承载普通中国家庭半生悲欢，道尽“活着本身就是意义”。",
        "palette": ["#854D0E", "#1C1917"], "doubanId": "1292365",
    },
    {
        "id": "schindler", "title": "辛德勒的名单", "en": "Schindler's List",
        "year": 1993, "rating": 9.5, "country": "美国", "runtime": "195分钟",
        "genres": ["剧情", "历史", "战争"], "director": "史蒂文·斯皮尔伯格", "cast": "连姆·尼森 / 本·金斯利",
        "quote": "救人一命，即救全世界。",
        "reason": "克制沉重的黑白摄影里，那抹红衣小女孩成为影史永恒痛点，见证人性微光如何在至暗时刻照亮生命。",
        "palette": ["#27272A", "#09090B"], "doubanId": "1295124",
    },
    {
        "id": "oppenheimer", "title": "奥本海默", "en": "Oppenheimer",
        "year": 2023, "rating": 8.8, "country": "美国/英国", "runtime": "180分钟",
        "genres": ["剧情", "传记", "历史"], "director": "克里斯托弗·诺兰", "cast": "基里安·墨菲 / 艾米莉·布朗特 / 小罗伯特·唐尼",
        "quote": "现在我成了死神，世界的毁灭者。",
        "reason": "三小时全程高能的文戏听证会惊悚片，三位一体核爆静音降临的瞬间令人屏息。",
        "palette": ["#B45309", "#18181B"], "doubanId": "35593344",
    },
    {
        "id": "hachiko", "title": "忠犬八公的故事", "en": "Hachi: A Dog's Tale",
        "year": 2009, "rating": 9.4, "country": "美国/英国", "runtime": "93分钟",
        "genres": ["剧情", "温情"], "director": "拉斯·霍尔斯道姆", "cast": "理查·基尔 / 琼·艾伦",
        "quote": "不要忘记你爱过的每一个人。",
        "reason": "平淡克制却后劲十足的催泪核弹。十年如一日在车站守候的身影，是对忠诚最纯粹的诠释。",
        "palette": ["#78350F", "#292524"], "doubanId": "3011091",
    },
    {
        "id": "soul", "title": "心灵奇旅", "en": "Soul",
        "year": 2020, "rating": 8.7, "country": "美国", "runtime": "101分钟",
        "genres": ["动画", "音乐", "治愈"], "director": "彼特·道格特", "cast": "杰米·福克斯 / 蒂娜·菲",
        "quote": "火花不是人生的目标，当你准备好活在当下，火花自然会被点亮。",
        "reason": "皮克斯送给疲惫成年人的解药。落叶、微风、热披萨和阳光——感受生活本身，从来不是虚度光阴。",
        "palette": ["#0284C7", "#1E1B4B"], "doubanId": "24733428",
    },
]


def _http_get_json(url: str, timeout: int = 8) -> Any:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", errors="replace"))


def _wind_dir_label(deg: float | None) -> str:
    if deg is None:
        return "微风"
    dirs = ["北风", "东北风", "东风", "东南风", "南风", "西南风", "西风", "西北风"]
    return dirs[int((deg + 22.5) // 45) % 8]


def _aqi_level(aqi: int | None) -> tuple[str, str]:
    if aqi is None:
        return "良", "good"
    if aqi <= 50:
        return "优", "excellent"
    if aqi <= 100:
        return "良", "good"
    if aqi <= 150:
        return "轻度污染", "moderate"
    if aqi <= 200:
        return "中度污染", "poor"
    return "重度污染", "bad"


def _build_life_tips(temp: float, wmo: int, uv: float, rain_prob: int) -> list[dict[str, str]]:
    if temp <= 2:
        cloth = "天气寒冷，建议羽绒服、厚大衣加围巾保暖"
    elif temp <= 10:
        cloth = "体感偏凉，建议毛衣搭防风夹克或风衣"
    elif temp <= 18:
        cloth = "体感舒适，建议长袖衬衫、针织衫或薄外套"
    elif temp <= 26:
        cloth = "温暖宜人，建议短袖或轻薄透气长袖"
    else:
        cloth = "气温较高，建议清凉短袖并注意补水防晒"

    if rain_prob >= 50 or wmo >= 51:
        car_wash = "近期有雨雪可能，不太适宜洗车"
    else:
        car_wash = "天气平稳无降水，非常适合洗车与出行"

    if uv >= 7:
        uv_tip = f"紫外线强 (UV {uv:.0f})，外出务必涂防晒/戴墨镜"
    elif uv >= 4:
        uv_tip = f"紫外线中等 (UV {uv:.0f})，午间户外适当防晒"
    else:
        uv_tip = f"紫外线较弱 (UV {uv:.0f})，舒适户外活动"

    return [
        {"title": "穿衣指数", "text": cloth},
        {"title": "洗车出行", "text": car_wash},
        {"title": "紫外线", "text": uv_tip},
    ]


class LifeExtensionsStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._coords_cache: dict[str, tuple[float, float]] = dict(CITY_COORDS)
        self._weather_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._daily_quote_date: str = ""
        self._daily_quote: dict[str, Any] | None = None
        self._movies_media_cache: dict[str, Any] = {}
        self._movies_media_mtime: float = -1.0

    def _get_movies_media(self) -> dict[str, Any]:
        try:
            if not MOVIES_MEDIA_FILE.exists():
                return {}
            mtime = MOVIES_MEDIA_FILE.stat().st_mtime
            if mtime != self._movies_media_mtime:
                data = json.loads(MOVIES_MEDIA_FILE.read_text(encoding="utf-8"))
                with self._lock:
                    self._movies_media_cache = data if isinstance(data, dict) else {}
                    self._movies_media_mtime = mtime
            return self._movies_media_cache
        except Exception as exc:
            log.warning("Failed to load movies_media.json: %s", exc)
            return self._movies_media_cache

    def _resolve_coords(self, city: str) -> tuple[float, float]:
        with self._lock:
            if city in self._coords_cache:
                return self._coords_cache[city]
        try:
            u = f"https://geocoding-api.open-meteo.com/v1/search?name={urllib.parse.quote(city)}&count=1&language=zh"
            d = _http_get_json(u, timeout=6)
            res = (d.get("results") or [])
            if res:
                pair = (float(res[0]["latitude"]), float(res[0]["longitude"]))
                with self._lock:
                    self._coords_cache[city] = pair
                return pair
        except Exception as exc:
            log.warning("Geocode failed for %s: %s", city, exc)
        return CITY_COORDS["济南"]

    def get_weather(self, city: str, force: bool = False) -> dict[str, Any]:
        city = (city or "济南").strip()
        now = time.time()
        with self._lock:
            cached = self._weather_cache.get(city)
            if not force and cached and (now - cached[0]) < 900:  # 15 min TTL
                return cached[1]

        lat, lon = self._resolve_coords(city)
        w_url = (
            f"https://api.open-meteo.com/v1/forecast?latitude={lat:.4f}&longitude={lon:.4f}"
            "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,wind_direction_10m"
            "&hourly=temperature_2m,weather_code,precipitation_probability"
            "&daily=weather_code,temperature_2m_max,temperature_2m_min,uv_index_max,precipitation_probability_max,sunrise,sunset"
            "&timezone=Asia%2FShanghai&forecast_days=7"
        )
        aqi_url = (
            f"https://air-quality-api.open-meteo.com/v1/air-quality?latitude={lat:.4f}&longitude={lon:.4f}"
            "&current=pm2_5,us_aqi"
        )

        w_data: dict[str, Any] = {}
        aqi_data: dict[str, Any] = {}
        with ThreadPoolExecutor(max_workers=2) as pool:
            f1 = pool.submit(_http_get_json, w_url, 8)
            f2 = pool.submit(_http_get_json, aqi_url, 6)
            w_data = f1.result()
            try:
                aqi_data = f2.result()
            except Exception:
                aqi_data = {}

        cur = w_data.get("current") or {}
        wmo = int(cur.get("weather_code") or 0)
        cond_text, cond_icon = WMO_WEATHER.get(wmo, ("多云", "cloud"))
        temp = round(float(cur.get("temperature_2m") or 0), 1)
        feels = round(float(cur.get("apparent_temperature") or temp), 1)
        humidity = int(round(float(cur.get("relative_humidity_2m") or 50)))
        wind_kmh = round(float(cur.get("wind_speed_10m") or 0), 1)
        wind_dir = _wind_dir_label(cur.get("wind_direction_10m"))

        aqi_cur = aqi_data.get("current") or {}
        us_aqi = int(round(float(aqi_cur["us_aqi"]))) if aqi_cur.get("us_aqi") is not None else None
        pm25 = round(float(aqi_cur["pm2_5"]), 1) if aqi_cur.get("pm2_5") is not None else None
        aqi_label, aqi_tier = _aqi_level(us_aqi)

        # Build next 24h hourly slice from current CN hour
        now_cn = datetime.now(CN_TZ)
        cur_hour_prefix = now_cn.strftime("%Y-%m-%dT%H")
        h_obj = w_data.get("hourly") or {}
        h_times = h_obj.get("time") or []
        h_temps = h_obj.get("temperature_2m") or []
        h_codes = h_obj.get("weather_code") or []
        h_probs = h_obj.get("precipitation_probability") or []

        start_idx = 0
        for i, t in enumerate(h_times):
            if t >= cur_hour_prefix:
                start_idx = i
                break

        hourly = []
        for i in range(start_idx, min(len(h_times), start_idx + 24)):
            hc = int(h_codes[i] or 0)
            htxt, hico = WMO_WEATHER.get(hc, ("多云", "cloud"))
            hourly.append({
                "time": h_times[i][11:16],
                "temp": round(float(h_temps[i]), 1),
                "text": htxt,
                "icon": hico,
                "rainProb": int(h_probs[i] or 0) if i < len(h_probs) else 0,
            })

        # Build 7-day forecast
        d_obj = w_data.get("daily") or {}
        d_times = d_obj.get("time") or []
        d_codes = d_obj.get("weather_code") or []
        d_max = d_obj.get("temperature_2m_max") or []
        d_min = d_obj.get("temperature_2m_min") or []
        d_uv = d_obj.get("uv_index_max") or []
        d_rain = d_obj.get("precipitation_probability_max") or []
        d_rise = d_obj.get("sunrise") or []
        d_set = d_obj.get("sunset") or []
        wk_names = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]

        daily = []
        for i in range(len(d_times)):
            dt_str = d_times[i]
            try:
                wd = wk_names[datetime.strptime(dt_str, "%Y-%m-%d").weekday()]
            except ValueError:
                wd = ""
            dc = int(d_codes[i] or 0)
            dtxt, dico = WMO_WEATHER.get(dc, ("多云", "cloud"))
            daily.append({
                "date": dt_str,
                "label": "今天" if i == 0 else ("明天" if i == 1 else wd),
                "text": dtxt,
                "icon": dico,
                "max": round(float(d_max[i]), 1),
                "min": round(float(d_min[i]), 1),
                "uv": round(float(d_uv[i] or 0), 1) if i < len(d_uv) else 0.0,
                "rainProb": int(d_rain[i] or 0) if i < len(d_rain) else 0,
                "sunrise": d_rise[i][11:16] if i < len(d_rise) else "--:--",
                "sunset": d_set[i][11:16] if i < len(d_set) else "--:--",
            })

        today_uv = daily[0]["uv"] if daily else 0.0
        today_rain = daily[0]["rainProb"] if daily else 0
        payload = {
            "city": city,
            "updatedAt": now_cn.strftime("%Y-%m-%d %H:%M"),
            "current": {
                "temp": temp,
                "feelsLike": feels,
                "text": cond_text,
                "icon": cond_icon,
                "humidity": humidity,
                "windSpeed": wind_kmh,
                "windDir": wind_dir,
                "uv": today_uv,
                "aqi": us_aqi,
                "pm25": pm25,
                "aqiLabel": aqi_label,
                "aqiTier": aqi_tier,
                "sunrise": daily[0]["sunrise"] if daily else "--:--",
                "sunset": daily[0]["sunset"] if daily else "--:--",
                "high": daily[0]["max"] if daily else temp,
                "low": daily[0]["min"] if daily else temp,
            },
            "tips": _build_life_tips(temp, wmo, today_uv, today_rain),
            "hourly": hourly,
            "daily": daily,
            "source": "Open-Meteo 实时气象",
        }
        with self._lock:
            self._weather_cache[city] = (time.time(), payload)
        return payload

    def get_quote(self, random_mode: bool = False) -> dict[str, Any]:
        today_str = datetime.now(CN_TZ).strftime("%Y-%m-%d")

        if random_mode:
            try:
                d = _http_get_json("https://v1.hitokoto.cn/?c=d&c=i&c=k&encode=json", timeout=5)
                if d.get("hitokoto"):
                    return {
                        "date": today_str,
                        "text": str(d["hitokoto"]).strip(),
                        "en": "",
                        "author": str(d.get("from_who") or "").strip(),
                        "source": str(d.get("from") or "一言").strip(),
                        "isRandom": True,
                    }
            except Exception:
                pass
            pick = random.choice(FALLBACK_QUOTES)
            return {"date": today_str, **pick, "isRandom": True}

        with self._lock:
            if self._daily_quote and self._daily_quote_date == today_str:
                return self._daily_quote

        # Try Shanbay bilingual daily quote first
        quote_obj = None
        try:
            sb = _http_get_json("https://apiv3.shanbay.com/weapps/dailyquote/quote/", timeout=6)
            cn = str(sb.get("translation") or "").strip()
            en = str(sb.get("content") or "").strip()
            author = str(sb.get("author") or "").strip()
            if cn:
                quote_obj = {
                    "date": today_str,
                    "text": cn,
                    "en": en,
                    "author": author,
                    "source": "每日一句",
                    "isRandom": False,
                }
        except Exception as exc:
            log.warning("Shanbay daily quote failed: %s", exc)

        if not quote_obj:
            idx = int(hashlib.md5(today_str.encode()).hexdigest(), 16) % len(FALLBACK_QUOTES)
            quote_obj = {"date": today_str, **FALLBACK_QUOTES[idx], "isRandom": False}

        with self._lock:
            self._daily_quote_date = today_str
            self._daily_quote = quote_obj
        return quote_obj

    def get_movies(self, history_days: int = 14) -> dict[str, Any]:
        today_cn = datetime.now(CN_TZ).date()
        epoch = datetime(2026, 1, 1).date()
        n = len(CURATED_MOVIES)
        media_map = self._get_movies_media()

        def build_entry(d_obj: Any, offset_idx: int) -> dict[str, Any]:
            days_since = (d_obj - epoch).days
            movie = dict(CURATED_MOVIES[days_since % n])
            media = media_map.get(movie["id"], {})
            q = urllib.parse.quote(movie["title"])
            movie["recDate"] = d_obj.strftime("%Y-%m-%d")
            movie["recLabel"] = "今日推荐" if offset_idx == 0 else ("昨日推荐" if offset_idx == 1 else f"{d_obj.month}月{d_obj.day}日")
            movie["poster"] = media.get("poster", "")
            raw_syn = (media.get("synopsis") or "").replace("\u3000", "").strip()
            movie["synopsis"] = raw_syn or movie["reason"]
            movie["stills"] = media.get("stills", [])
            movie["links"] = {
                "douban": f"https://movie.douban.com/subject/{movie['doubanId']}/",
                "bilibili": f"https://search.bilibili.com/all?keyword={q}",
                "tencent": f"https://v.qq.com/x/search/?q={q}",
                "iqiyi": f"https://so.iqiyi.com/so/q_{q}",
                "youku": f"https://so.youku.com/search_video/q_{q}",
                "resource": f"https://cn.bing.com/search?q={urllib.parse.quote(movie['title'] + ' 高清 在线观看 字幕')}",
            }
            return movie

        today_movie = build_entry(today_cn, 0)
        history = [build_entry(today_cn - timedelta(days=i), i) for i in range(1, history_days + 1)]
        return {
            "today": today_movie,
            "history": history,
            "poolSize": n,
        }


life_store = LifeExtensionsStore()
