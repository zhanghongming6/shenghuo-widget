#!/usr/bin/env python3
"""
China Real-Time Life & Market Pulse Backend Service
Serves:
  - /api/prices, /api/cities : Real-time China fuel prices (Eastmoney + Qiyoujiage)
  - /api/gold                : Real-time gold spot, futures, jewelry brands & 15d history
  - /api/stocks              : Real-time global stock indices (CN / HK / US / Asia / EU)
  - /api/hot                 : Real-time Baidu, Douyin, Weibo hot search boards
  - /api/refresh, /api/health
Zero third-party dependencies (Python 3.11 stdlib only).
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
import logging
import os
import re
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from extensions import life_store
from funds_news import fund_news_store
from cloud_sync import CloudSyncStore
from api_guard import api_guard
from lottery import lottery_store
from wallpapers import wallpaper_store

cloud_sync_store = CloudSyncStore()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
log = logging.getLogger("oil-price")

CN_TZ = timezone(timedelta(hours=8))
BASE_DIR = Path(__file__).resolve().parent
CACHE_FILE = BASE_DIR / "cache_snapshot.json"
HOST = os.environ.get("OIL_HOST", "127.0.0.1")
PORT = int(os.environ.get("OIL_PORT", "8788"))
CACHE_TTL_SEC = int(os.environ.get("OIL_CACHE_TTL", "1800"))  # 30m oil
HISTORY_TTL_SEC = 7200  # 2h oil history
GOLD_SPOT_TTL_SEC = 30  # 30s gold real-time
GOLD_META_TTL_SEC = 1800  # 30m jewelry & kline
STOCKS_TTL_SEC = 20  # 20s global stocks
HOT_TTL_SEC = 180  # 3m hot search boards
MANUAL_REFRESH_COOLDOWN = 15  # seconds

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
)

# =============================================================================
# 1. Oil Price Directory & Brand Catalog
# =============================================================================
PROVINCE_CITIES: dict[str, list[str]] = {
    "山东": [
        "济南", "青岛", "烟台", "潍坊", "临沂", "济宁", "淄博", "威海",
        "泰安", "聊城", "德州", "滨州", "东营", "菏泽", "枣庄", "日照",
    ],
    "北京": ["北京"],
    "上海": ["上海"],
    "天津": ["天津"],
    "重庆": ["重庆"],
    "广东": [
        "广州", "深圳", "东莞", "佛山", "珠海", "惠州", "中山", "江门",
        "汕头", "湛江", "茂名", "肇庆", "梅州", "清远", "韶关", "揭阳",
    ],
    "江苏": [
        "南京", "苏州", "无锡", "常州", "南通", "徐州", "扬州", "盐城",
        "泰州", "镇江", "淮安", "连云港", "宿迁",
    ],
    "浙江": [
        "杭州", "宁波", "温州", "嘉兴", "绍兴", "金华", "台州", "湖州",
        "衢州", "丽水", "舟山",
    ],
    "四川": [
        "成都", "绵阳", "德阳", "宜宾", "南充", "泸州", "乐山", "达州",
        "内江", "自贡", "眉山", "遂宁", "广安", "攀枝花",
    ],
    "湖北": [
        "武汉", "宜昌", "襄阳", "荆州", "黄冈", "十堰", "孝感", "荆门",
        "黄石", "咸宁", "恩施", "随州", "鄂州",
    ],
    "河南": [
        "郑州", "洛阳", "南阳", "新乡", "许昌", "安阳", "开封", "平顶山",
        "商丘", "周口", "信阳", "焦作", "驻马店", "濮阳", "漯河", "三门峡",
    ],
    "河北": [
        "石家庄", "唐山", "保定", "廊坊", "沧州", "邯郸", "秦皇岛", "邢台",
        "张家口", "承德", "衡水",
    ],
    "湖南": [
        "长沙", "株洲", "湘潭", "衡阳", "岳阳", "常德", "郴州", "邵阳",
        "永州", "益阳", "怀化", "娄底", "张家界",
    ],
    "福建": [
        "福州", "厦门", "泉州", "漳州", "莆田", "宁德", "龙岩", "三明", "南平",
    ],
    "安徽": [
        "合肥", "芜湖", "蚌埠", "马鞍山", "安庆", "阜阳", "滁州", "宿州",
        "六安", "亳州", "淮南", "宣城", "淮北", "铜陵", "黄山", "池州",
    ],
    "陕西": [
        "西安", "咸阳", "宝鸡", "渭南", "榆林", "延安", "汉中", "安康", "商洛", "铜川",
    ],
    "辽宁": [
        "沈阳", "大连", "鞍山", "抚顺", "本溪", "丹东", "锦州", "营口",
        "盘锦", "葫芦岛", "辽阳", "铁岭", "朝阳", "阜新",
    ],
    "江西": [
        "南昌", "赣州", "九江", "宜春", "吉安", "上饶", "抚州", "景德镇", "萍乡", "新余", "鹰潭",
    ],
    "山西": [
        "太原", "大同", "运城", "临汾", "长治", "晋中", "吕梁", "晋城", "忻州", "阳泉", "朔州",
    ],
    "广西": [
        "南宁", "柳州", "桂林", "玉林", "北海", "钦州", "贵港", "梧州", "百色", "防城港",
    ],
    "云南": [
        "昆明", "曲靖", "大理", "玉溪", "红河", "丽江", "保山", "昭通", "西双版纳", "楚雄",
    ],
    "贵州": [
        "贵阳", "遵义", "六盘水", "毕节", "安顺", "铜仁", "黔东南", "黔南",
    ],
    "吉林": [
        "长春", "吉林", "四平", "通化", "延边", "松原", "白城", "辽源", "白山",
    ],
    "黑龙江": [
        "哈尔滨", "大庆", "齐齐哈尔", "牡丹江", "佳木斯", "绥化", "鸡西", "黑河", "伊春",
    ],
    "内蒙古": [
        "呼和浩特", "包头", "鄂尔多斯", "赤峰", "通辽", "呼伦贝尔", "乌海", "巴彦淖尔", "乌兰察布",
    ],
    "新疆": [
        "乌鲁木齐", "克拉玛依", "昌吉", "伊犁", "喀什", "库尔勒", "阿克苏", "哈密", "石河子",
    ],
    "甘肃": [
        "兰州", "天水", "酒泉", "庆阳", "白银", "武威", "张掖", "平凉", "嘉峪关", "定西",
    ],
    "海南": ["海口", "三亚", "儋州", "琼海", "文昌", "万宁", "澄迈"],
    "宁夏": ["银川", "吴忠", "石嘴山", "中卫", "固原"],
    "青海": ["西宁", "海东", "格尔木", "德令哈", "海北"],
    "西藏": ["拉萨", "日喀则", "林芝", "昌都", "山南", "那曲"],
}

HOT_CITIES = [
    "济南", "青岛", "北京", "上海", "广州", "深圳",
    "杭州", "南京", "成都", "武汉", "郑州", "西安",
    "苏州", "天津", "重庆", "长沙", "烟台", "合肥",
]

CITY_TO_PROVINCE: dict[str, str] = {}
for _prov, _cities in PROVINCE_CITIES.items():
    CITY_TO_PROVINCE[_prov] = _prov
    for _c in _cities:
        CITY_TO_PROVINCE[_c] = _prov

HIGH_COMPETITION_PROVINCES = {"山东", "河北", "河南", "江苏", "浙江", "广东", "四川", "辽宁"}

BRAND_CATALOG: list[dict[str, Any]] = [
    {
        "id": "sinopec", "name": "中国石化", "short": "中石化", "en": "Sinopec",
        "category": "state", "categoryLabel": "国营直营", "accent": "#C8102E",
        "badge": "易捷加油",
        "defaultDiscount": {"92": 0.30, "95": 0.35, "98": 0.40, "0": 0.25},
        "extraDiscountHighComp": 0.15,
        "couponHint": "易捷钱包 / 爱跑98券 / 周五会员日满减",
        "memberDay": "每月10日 / 每周五权益日",
        "qualityNote": "国营大站油品稳定，网点覆盖最广",
        "promoTags": ["易捷满200减10~20", "一键加油直降", "国营品质"],
    },
    {
        "id": "petrochina", "name": "中国石油", "short": "中石油", "en": "PetroChina",
        "category": "state", "categoryLabel": "国营直营", "accent": "#D97706",
        "badge": "中油好客e站",
        "defaultDiscount": {"92": 0.35, "95": 0.35, "98": 0.40, "0": 0.30},
        "extraDiscountHighComp": 0.15,
        "couponHint": "昆仑e享卡 / 好客e站满减券 / 银行立减",
        "memberDay": "每月10日 / 周二、周六会员日",
        "qualityNote": "北方及高速网点密集，油卡活动多",
        "promoTags": ["好客e站直降", "建行/工行满减", "免费洗车券"],
    },
    {
        "id": "shell", "name": "壳牌石油", "short": "壳牌", "en": "Shell",
        "category": "intl", "categoryLabel": "外资合资", "accent": "#E11D48",
        "badge": "壳牌智享汇",
        "defaultDiscount": {"92": 0.50, "95": 0.55, "98": 0.60, "0": 0.35},
        "extraDiscountHighComp": 0.25,
        "couponHint": "壳牌会员日直降 / V-Power 体验券 / 微信立减金",
        "memberDay": "每周二 / 每周五会员日（部分站直降0.5~0.9元）",
        "qualityNote": "添加剂清洁口碑佳，山东/华北会员日力度大",
        "promoTags": ["会员日直降", "V-Power 95/98", "高口碑"],
    },
    {
        "id": "cnooc", "name": "中国海油", "short": "中海油", "en": "CNOOC",
        "category": "state", "categoryLabel": "央企直营", "accent": "#0369A1",
        "badge": "海油加油",
        "defaultDiscount": {"92": 0.55, "95": 0.55, "98": 0.50, "0": 0.40},
        "extraDiscountHighComp": 0.15,
        "couponHint": "海油小程序直降 / 夜间特惠 / 满200送洗车",
        "memberDay": "每周三 / 周末直降活动",
        "qualityNote": "央企背景且常年直降力度亲民，性价比突出",
        "promoTags": ["央企直降", "常年优惠", "免费自助洗车"],
    },
    {
        "id": "sinochem", "name": "中化石油", "short": "中化", "en": "Sinochem",
        "category": "state", "categoryLabel": "央企直营", "accent": "#1D4ED8",
        "badge": "中化加油",
        "defaultDiscount": {"92": 0.60, "95": 0.60, "98": 0.55, "0": 0.45},
        "extraDiscountHighComp": 0.20,
        "couponHint": "中化会员直降 / 满减红包 / 积分抵现",
        "memberDay": "每周五会员日直降",
        "qualityNote": "央企油源，山东、华东、华南站点优惠积极",
        "promoTags": ["央企油源", "会员日大额直降", "积分抵油费"],
    },
    {
        "id": "total", "name": "道达尔能源", "short": "道达尔", "en": "TotalEnergies",
        "category": "intl", "categoryLabel": "外资品牌", "accent": "#EA580C",
        "badge": "道达尔优享",
        "defaultDiscount": {"92": 0.45, "95": 0.50, "98": 0.55, "0": 0.30},
        "extraDiscountHighComp": 0.15,
        "couponHint": "小程序会员直降 / 周四特惠 / 便利店组合券",
        "memberDay": "每周四会员特惠日",
        "qualityNote": "欧洲能源品牌，服务体验与油品清洁度较好",
        "promoTags": ["外资品质", "周四特惠", "洗车套餐"],
    },
    {
        "id": "sinoil_xiaoju", "name": "小桔加油 / 团油合作站", "short": "平台合作站", "en": "Xiaoju / Tuanyou",
        "category": "value", "categoryLabel": "互联网优选", "accent": "#0F766E",
        "badge": "App直降+券",
        "defaultDiscount": {"92": 0.85, "95": 0.85, "98": 0.70, "0": 0.60},
        "extraDiscountHighComp": 0.25,
        "couponHint": "小桔加油 / 团油 / 滴滴车主券叠加立减",
        "memberDay": "每日时段特惠（夜间/错峰更低）",
        "qualityNote": "聚合本地品牌民营与合资站，价格优势明显",
        "promoTags": ["直降+叠加券", "错峰低价", "高性价比"],
    },
    {
        "id": "local_private", "name": "本地大型连锁民营站", "short": "连锁民营", "en": "Local Chain",
        "category": "value", "categoryLabel": "高性价比", "accent": "#15803D",
        "badge": "地炼直供/挂牌直降",
        "defaultDiscount": {"92": 1.00, "95": 0.95, "98": 0.80, "0": 0.70},
        "extraDiscountHighComp": 0.30,
        "couponHint": "如京博/东明/海科/强林等大型连锁，充值或会员日优惠更大",
        "memberDay": "每周一/周三/周五挂牌直降",
        "qualityNote": "山东等炼化大省连锁大站性价比极高，建议优先选知名连锁",
        "promoTags": ["挂牌直降", "大型连锁", "省钱首选"],
    },
]

# =============================================================================
# 2. Global Stock Indices Config
# =============================================================================
GLOBAL_INDICES_SPEC: list[dict[str, str]] = [
    {"secid": "1.000001", "code": "000001", "name": "上证指数", "en": "SSE Composite", "region": "cn", "regionLabel": "A股", "flag": "CN"},
    {"secid": "0.399001", "code": "399001", "name": "深证成指", "en": "SZSE Component", "region": "cn", "regionLabel": "A股", "flag": "CN"},
    {"secid": "0.399006", "code": "399006", "name": "创业板指", "en": "ChiNext", "region": "cn", "regionLabel": "A股", "flag": "CN"},
    {"secid": "1.000300", "code": "000300", "name": "沪深300", "en": "CSI 300", "region": "cn", "regionLabel": "A股", "flag": "CN"},
    {"secid": "1.000688", "code": "000688", "name": "科创50", "en": "STAR 50", "region": "cn", "regionLabel": "A股", "flag": "CN"},
    {"secid": "100.HSI", "code": "HSI", "name": "恒生指数", "en": "Hang Seng", "region": "hk", "regionLabel": "港股", "flag": "HK"},
    {"secid": "124.HSTECH", "code": "HSTECH", "name": "恒生科技", "en": "HS TECH", "region": "hk", "regionLabel": "港股", "flag": "HK"},
    {"secid": "100.NDX", "code": "NDX", "name": "纳斯达克100", "en": "NASDAQ 100", "region": "us", "regionLabel": "美股", "flag": "US"},
    {"secid": "100.SPX", "code": "SPX", "name": "标普500", "en": "S&P 500", "region": "us", "regionLabel": "美股", "flag": "US"},
    {"secid": "100.DJIA", "code": "DJIA", "name": "道琼斯工业", "en": "Dow Jones", "region": "us", "regionLabel": "美股", "flag": "US"},
    {"secid": "100.N225", "code": "N225", "name": "日经225", "en": "Nikkei 225", "region": "asia", "regionLabel": "亚太", "flag": "JP"},
    {"secid": "100.KS11", "code": "KS11", "name": "韩国KOSPI", "en": "KOSPI", "region": "asia", "regionLabel": "亚太", "flag": "KR"},
    {"secid": "100.GDAXI", "code": "GDAXI", "name": "德国DAX30", "en": "DAX 30", "region": "eu", "regionLabel": "欧洲", "flag": "DE"},
    {"secid": "100.FTSE", "code": "FTSE", "name": "英国富时100", "en": "FTSE 100", "region": "eu", "regionLabel": "欧洲", "flag": "UK"},
    {"secid": "100.FCHI", "code": "FCHI", "name": "法国CAC40", "en": "CAC 40", "region": "eu", "regionLabel": "欧洲", "flag": "FR"},
]

# 58 Flagship Global Listed Stocks (Real-time via Tencent Finance)
MAJOR_STOCKS_SPEC: list[dict[str, Any]] = [
    # A股核心 (16)
    {"qcode": "sh600519", "code": "600519", "name": "贵州茅台", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "白酒消费", "currency": "¥", "featured": True},
    {"qcode": "sz300750", "code": "300750", "name": "宁德时代", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "新能源电池", "currency": "¥", "featured": True},
    {"qcode": "sz002594", "code": "002594", "name": "比亚迪", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "新能源汽车", "currency": "¥", "featured": True},
    {"qcode": "sh601398", "code": "601398", "name": "工商银行", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "国有大行", "currency": "¥", "featured": False},
    {"qcode": "sh600036", "code": "600036", "name": "招商银行", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "零售银行", "currency": "¥", "featured": False},
    {"qcode": "sh601318", "code": "601318", "name": "中国平安", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "综合金融", "currency": "¥", "featured": True},
    {"qcode": "sz000858", "code": "000858", "name": "五粮液", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "白酒消费", "currency": "¥", "featured": False},
    {"qcode": "sh688981", "code": "688981", "name": "中芯国际", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "半导体制造", "currency": "¥", "featured": True},
    {"qcode": "sh688256", "code": "688256", "name": "寒武纪-U", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "AI芯片", "currency": "¥", "featured": True},
    {"qcode": "sz300059", "code": "300059", "name": "东方财富", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "互联网券商", "currency": "¥", "featured": True},
    {"qcode": "sh600900", "code": "600900", "name": "长江电力", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "水电红利", "currency": "¥", "featured": False},
    {"qcode": "sz000333", "code": "000333", "name": "美的集团", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "智能家电", "currency": "¥", "featured": False},
    {"qcode": "sh601899", "code": "601899", "name": "紫金矿业", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "黄金有色", "currency": "¥", "featured": False},
    {"qcode": "sz300308", "code": "300308", "name": "中际旭创", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "AI光模块", "currency": "¥", "featured": False},
    {"qcode": "sh601138", "code": "601138", "name": "工业富联", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "AI服务器", "currency": "¥", "featured": False},
    {"qcode": "sh600938", "code": "600938", "name": "中国海油", "market": "cn", "marketLabel": "A股", "region": "cn", "sector": "油气能源", "currency": "¥", "featured": False},
    # 港股核心 (12)
    {"qcode": "hk00700", "code": "00700", "name": "腾讯控股", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "互联网社交", "currency": "HK$", "featured": True},
    {"qcode": "hk09988", "code": "09988", "name": "阿里巴巴-W", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "电商与云AI", "currency": "HK$", "featured": True},
    {"qcode": "hk03690", "code": "03690", "name": "美团-W", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "本地生活", "currency": "HK$", "featured": True},
    {"qcode": "hk01810", "code": "01810", "name": "小米集团-W", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "手机与汽车", "currency": "HK$", "featured": True},
    {"qcode": "hk01211", "code": "01211", "name": "比亚迪股份", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "新能源汽车", "currency": "HK$", "featured": False},
    {"qcode": "hk09618", "code": "09618", "name": "京东集团-SW", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "供应链电商", "currency": "HK$", "featured": False},
    {"qcode": "hk09999", "code": "09999", "name": "网易-S", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "数字娱乐", "currency": "HK$", "featured": False},
    {"qcode": "hk00005", "code": "00005", "name": "汇丰控股", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "国际银行", "currency": "HK$", "featured": False},
    {"qcode": "hk00941", "code": "00941", "name": "中国移动", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "通信红利", "currency": "HK$", "featured": False},
    {"qcode": "hk00981", "code": "00981", "name": "中芯国际(港)", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "芯片代工", "currency": "HK$", "featured": False},
    {"qcode": "hk09992", "code": "09992", "name": "泡泡玛特", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "潮玩新消费", "currency": "HK$", "featured": False},
    {"qcode": "hk02015", "code": "02015", "name": "理想汽车-W", "market": "hk", "marketLabel": "港股", "region": "hk", "sector": "智能电动车", "currency": "HK$", "featured": False},
    # 美股巨头 (14)
    {"qcode": "usNVDA", "code": "NVDA", "name": "英伟达", "market": "us", "marketLabel": "美股", "region": "us", "sector": "AI算力GPU", "currency": "$", "featured": True},
    {"qcode": "usAAPL", "code": "AAPL", "name": "苹果", "market": "us", "marketLabel": "美股", "region": "us", "sector": "消费电子", "currency": "$", "featured": True},
    {"qcode": "usMSFT", "code": "MSFT", "name": "微软", "market": "us", "marketLabel": "美股", "region": "us", "sector": "云计算与AI", "currency": "$", "featured": True},
    {"qcode": "usGOOGL", "code": "GOOGL", "name": "谷歌", "market": "us", "marketLabel": "美股", "region": "us", "sector": "搜索与AI", "currency": "$", "featured": True},
    {"qcode": "usAMZN", "code": "AMZN", "name": "亚马逊", "market": "us", "marketLabel": "美股", "region": "us", "sector": "电商与AWS", "currency": "$", "featured": True},
    {"qcode": "usMETA", "code": "META", "name": "Meta", "market": "us", "marketLabel": "美股", "region": "us", "sector": "社交与AI", "currency": "$", "featured": True},
    {"qcode": "usTSLA", "code": "TSLA", "name": "特斯拉", "market": "us", "marketLabel": "美股", "region": "us", "sector": "电动车与智驾", "currency": "$", "featured": True},
    {"qcode": "usTSM", "code": "TSM", "name": "台积电", "market": "us", "marketLabel": "美股", "region": "us", "sector": "先进晶圆", "currency": "$", "featured": True},
    {"qcode": "usAVGO", "code": "AVGO", "name": "博通", "market": "us", "marketLabel": "美股", "region": "us", "sector": "AI网络芯片", "currency": "$", "featured": False},
    {"qcode": "usAMD", "code": "AMD", "name": "AMD", "market": "us", "marketLabel": "美股", "region": "us", "sector": "处理器与GPU", "currency": "$", "featured": False},
    {"qcode": "usNFLX", "code": "NFLX", "name": "奈飞", "market": "us", "marketLabel": "美股", "region": "us", "sector": "流媒体", "currency": "$", "featured": False},
    {"qcode": "usBRK.B", "code": "BRK.B", "name": "伯克希尔B", "market": "us", "marketLabel": "美股", "region": "us", "sector": "多元投资", "currency": "$", "featured": False},
    {"qcode": "usORCL", "code": "ORCL", "name": "甲骨文", "market": "us", "marketLabel": "美股", "region": "us", "sector": "云基础设施", "currency": "$", "featured": False},
    {"qcode": "usLLY", "code": "LLY", "name": "礼来", "market": "us", "marketLabel": "美股", "region": "us", "sector": "创新医药", "currency": "$", "featured": False},
    # 热门中概股 (8)
    {"qcode": "usPDD", "code": "PDD", "name": "拼多多", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "跨境社交电商", "currency": "$", "featured": True},
    {"qcode": "usBABA", "code": "BABA", "name": "阿里巴巴(美)", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "电商与云", "currency": "$", "featured": False},
    {"qcode": "usNIO", "code": "NIO", "name": "蔚来", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "高端电动车", "currency": "$", "featured": False},
    {"qcode": "usXPEV", "code": "XPEV", "name": "小鹏汽车", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "智能驾驶", "currency": "$", "featured": False},
    {"qcode": "usTCOM", "code": "TCOM", "name": "携程", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "在线旅游", "currency": "$", "featured": False},
    {"qcode": "usFUTU", "code": "FUTU", "name": "富途控股", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "科技券商", "currency": "$", "featured": False},
    {"qcode": "usBIDU", "code": "BIDU", "name": "百度", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "AI与搜索", "currency": "$", "featured": False},
    {"qcode": "usBILI", "code": "BILI", "name": "哔哩哔哩", "market": "cn_us", "marketLabel": "中概", "region": "us", "sector": "视频社区", "currency": "$", "featured": False},
    # 亚太/欧洲旗舰ADR (8)
    {"qcode": "usTM", "code": "TM", "name": "丰田汽车", "market": "intl", "marketLabel": "日股ADR", "region": "asia", "sector": "全球汽车龙头", "currency": "$", "featured": False},
    {"qcode": "usSONY", "code": "SONY", "name": "索尼", "market": "intl", "marketLabel": "日股ADR", "region": "asia", "sector": "影音游戏科技", "currency": "$", "featured": False},
    {"qcode": "usMUFG", "code": "MUFG", "name": "三菱日联", "market": "intl", "marketLabel": "日股ADR", "region": "asia", "sector": "日本金融巨头", "currency": "$", "featured": False},
    {"qcode": "usPKX", "code": "PKX", "name": "浦项制铁", "market": "intl", "marketLabel": "韩股ADR", "region": "asia", "sector": "韩国工业巨头", "currency": "$", "featured": False},
    {"qcode": "usASML", "code": "ASML", "name": "阿斯麦 ASML", "market": "intl", "marketLabel": "欧股ADR", "region": "eu", "sector": "光刻机龙头", "currency": "$", "featured": True},
    {"qcode": "usSAP", "code": "SAP", "name": "SAP", "market": "intl", "marketLabel": "欧股ADR", "region": "eu", "sector": "德国企业软件", "currency": "$", "featured": False},
    {"qcode": "usNVO", "code": "NVO", "name": "诺和诺德", "market": "intl", "marketLabel": "欧股ADR", "region": "eu", "sector": "欧洲医药巨头", "currency": "$", "featured": False},
    {"qcode": "usAZN", "code": "AZN", "name": "阿斯利康", "market": "intl", "marketLabel": "欧股ADR", "region": "eu", "sector": "英国生物医药", "currency": "$", "featured": False},
]
MAJOR_STOCKS_BY_QCODE: dict[str, dict[str, Any]] = {s["qcode"]: s for s in MAJOR_STOCKS_SPEC}

INDEX_STOCK_MAP: dict[str, dict[str, Any]] = {
    "1.000001": {"qcode": "sh000001", "desc": "上海证券交易所综合指数，反映沪市全部A/B股整体表现", "stocks": ["sh600519", "sh601398", "sh600036", "sh601318", "sh600900", "sh601899", "sh601138", "sh600938", "sh688981"]},
    "0.399001": {"qcode": "sz399001", "desc": "深圳证券交易所最具代表性的500家核心上市企业指数", "stocks": ["sz300750", "sz002594", "sz000858", "sz000333", "sz300059", "sz300308"]},
    "0.399006": {"qcode": "sz399006", "desc": "聚焦新能源、AI算力与高成长创新企业的深市核心指数", "stocks": ["sz300750", "sz300059", "sz300308", "sz002594", "sh688981", "sh688256"]},
    "1.000300": {"qcode": "sh000300", "desc": "横跨沪深两市市值最大、流动性最好的300只蓝筹龙头", "stocks": ["sh600519", "sz300750", "sh601318", "sh600036", "sz002594", "sh600900", "sz000333", "sh601899", "sz000858", "sh601398"]},
    "1.000688": {"qcode": "sh000688", "desc": "科创板硬科技风向标，覆盖半导体、AI芯片与高端制造", "stocks": ["sh688981", "sh688256", "sz300308", "sh601138", "sz300750"]},
    "100.HSI": {"qcode": "hkHSI", "desc": "香港联交所旗舰蓝筹指数，汇聚科网巨头与跨国金融龙头", "stocks": ["hk00700", "hk09988", "hk03690", "hk01810", "hk00005", "hk00941", "hk01211", "hk09618", "hk09999", "hk09992"]},
    "124.HSTECH": {"qcode": "hkHSTECH", "desc": "追踪香港上市的30家最大科技与互联网创新龙头企业", "stocks": ["hk00700", "hk09988", "hk03690", "hk01810", "hk09618", "hk09999", "hk00981", "hk02015"]},
    "100.NDX": {"qcode": "usNDX", "desc": "全球科技成长股核心基准，由纳斯达克100家顶级非金融巨头构成", "stocks": ["usNVDA", "usAAPL", "usMSFT", "usGOOGL", "usAMZN", "usMETA", "usTSLA", "usAVGO", "usAMD", "usNFLX", "usPDD"]},
    "100.SPX": {"qcode": "usINX", "desc": "美股最具代表性的500家大型上市公司指数，全球资产定价锚", "stocks": ["usAAPL", "usNVDA", "usMSFT", "usAMZN", "usGOOGL", "usMETA", "usTSLA", "usBRK.B", "usAVGO", "usLLY", "usORCL"]},
    "100.DJIA": {"qcode": "usDJI", "desc": "由美国30家历史悠久、实力雄厚的蓝筹巨头组成的经典指数", "stocks": ["usAAPL", "usMSFT", "usAMZN", "usNVDA", "usBRK.B", "usORCL", "usLLY"]},
    "100.N225": {"qcode": "gzN225", "desc": "东京证券交易所核心蓝筹基准，关联日本汽车、消费电子与金融巨头（ADR实时参考）", "stocks": ["usTM", "usSONY", "usMUFG", "usTSM"]},
    "100.KS11": {"qcode": "gzKS11", "desc": "韩国综合股价指数，聚焦亚太半导体、制造与工业巨头（ADR实时参考）", "stocks": ["usPKX", "usTSM", "usTM", "usSONY"]},
    "100.GDAXI": {"qcode": "gzGDAXI", "desc": "法兰克福证券交易所旗舰蓝筹指数，关联欧洲工业软件与高端制造龙头（ADR参考）", "stocks": ["usSAP", "usASML", "usNVO", "usAZN"]},
    "100.FTSE": {"qcode": "gzFTSE", "desc": "伦敦证券交易所市值前100大跨国企业，金融与医药权重突出（实时关联）", "stocks": ["usAZN", "hk00005", "usNVO", "usASML", "usSAP"]},
    "100.FCHI": {"qcode": "gzFCHI", "desc": "巴黎泛欧交易所核心蓝筹指数，关联欧洲科技与生命科学龙头（ADR参考）", "stocks": ["usASML", "usSAP", "usNVO", "usAZN"]},
}

JEWELRY_BRAND_NAMES = [
    ("周大福", "Chow Tai Fook", "#B91C1C"),
    ("老凤祥", "Lao Feng Xiang", "#B45309"),
    ("周生生", "Chow Sang Sang", "#92400E"),
    ("六福", "六福珠宝", "#A16207"),
    ("老庙", "老庙黄金", "#C2410C"),
    ("周六福", "周六福", "#9A3412"),
    ("菜百", "菜百首饰", "#0F766E"),
]


# =============================================================================
# Helpers
# =============================================================================
def http_get_text(url: str, extra_headers: dict[str, str] | None = None, timeout: int = 10) -> str:
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json, text/html, */*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9",
    }
    if extra_headers:
        headers.update(extra_headers)
    req = urllib.request.Request(url, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read()
        try:
            return raw.decode("utf-8")
        except UnicodeDecodeError:
            return raw.decode("gb18030", errors="replace")


def parse_float(val: Any) -> float | None:
    if val is None or val == "-":
        return None
    try:
        v = float(val)
        return round(v, 2) if v > 0 else None
    except (ValueError, TypeError):
        return None


def parse_signed_float(val: Any, digits: int = 2) -> float:
    if val is None or val == "-":
        return 0.0
    try:
        return round(float(val), digits)
    except (ValueError, TypeError):
        return 0.0


def format_heat(num: Any) -> str:
    try:
        n = int(float(num))
    except (ValueError, TypeError):
        return ""
    if n <= 0:
        return ""
    if n >= 100000000:
        return f"{n / 100000000:.2f}亿"
    if n >= 10000:
        return f"{n / 10000:.1f}万"
    return str(n)


def now_cn_str() -> str:
    return datetime.now(CN_TZ).strftime("%Y-%m-%d %H:%M:%S")


def get_market_status(region: str) -> tuple[bool, str]:
    """Approximate live session indicator in Beijing time (UTC+8)."""
    now = datetime.now(CN_TZ)
    wd = now.weekday()  # 0=Mon .. 6=Sun
    hm = now.hour * 60 + now.minute

    if wd >= 5:
        # US Friday session spills into Saturday early morning BJT
        if region == "us" and wd == 5 and hm < 5 * 60:
            return True, "交易中"
        if region == "eu" and wd == 5 and hm < 1 * 60:
            return True, "交易中"
        return False, "休市"

    if region == "cn":
        if (9 * 60 + 30 <= hm <= 11 * 60 + 30) or (13 * 60 <= hm <= 15 * 60):
            return True, "交易中"
        if 11 * 60 + 30 < hm < 13 * 60:
            return False, "午间休市"
        return False, "已收盘"
    if region == "hk":
        if (9 * 60 + 30 <= hm <= 12 * 60) or (13 * 60 <= hm <= 16 * 60):
            return True, "交易中"
        if 12 * 60 < hm < 13 * 60:
            return False, "午间休市"
        return False, "已收盘"
    if region == "asia":
        if (8 * 60 <= hm <= 14 * 60 + 30):
            return True, "交易中"
        return False, "已收盘"
    if region == "eu":
        if hm >= 15 * 60 or hm < 0 * 60 + 30:
            return True, "交易中"
        return False, "未开盘"
    if region == "us":
        if hm >= 21 * 60 + 30 or hm < 5 * 60:
            return True, "交易中"
        return False, "盘外/休市"
    return False, "参考行情"


# =============================================================================
# Upstream Fetchers: Oil
# =============================================================================
def fetch_eastmoney_latest() -> tuple[dict[str, dict[str, Any]], str]:
    url = (
        "https://datacenter-web.eastmoney.com/api/data/v1/get"
        "?reportName=RPTA_WEB_YJ_JH&columns=ALL&pageSize=40"
        "&sortColumns=DIM_DATE&sortTypes=-1"
    )
    payload = json.loads(http_get_text(url, timeout=10))
    rows = payload.get("result", {}).get("data", []) or []
    provinces: dict[str, dict[str, Any]] = {}
    latest_date = ""

    for row in rows:
        prov = str(row.get("CITYNAME") or "").strip()
        if not prov or prov in provinces:
            continue
        dim_date = str(row.get("DIM_DATE") or "")[:10]
        if not latest_date and dim_date:
            latest_date = dim_date
        p92 = parse_float(row.get("V92"))
        p95 = parse_float(row.get("V95"))
        p89 = parse_float(row.get("V89"))
        p0 = parse_float(row.get("V0"))
        if not p92:
            continue
        provinces[prov] = {
            "province": prov,
            "adjustDate": dim_date,
            "prices": {
                "92": p92,
                "95": p95 or round(p92 + 0.56, 2),
                "98": round((p95 or p92 + 0.56) + 1.00, 2),
                "0": p0 or round(p92 - 0.36, 2),
                "89": p89 or round(p92 - 0.56, 2),
            },
            "changes": {
                "92": parse_signed_float(row.get("ZDE92")),
                "95": parse_signed_float(row.get("ZDE95")),
                "98": parse_signed_float(row.get("ZDE95")),
                "0": parse_signed_float(row.get("ZDE0")),
                "89": parse_signed_float(row.get("ZDE89")),
            },
            "prevPrices": {
                "92": parse_float(row.get("QE92")),
                "95": parse_float(row.get("QE95")),
                "0": parse_float(row.get("QE0")),
                "89": parse_float(row.get("QE89")),
            },
        }
    return provinces, latest_date


def fetch_eastmoney_history(province: str, limit: int = 12) -> list[dict[str, Any]]:
    encoded = urllib.parse.quote(f'(CITYNAME="{province}")')
    url = (
        "https://datacenter-web.eastmoney.com/api/data/v1/get"
        f"?reportName=RPTA_WEB_YJ_JH&columns=ALL&pageSize={limit}"
        f"&sortColumns=DIM_DATE&sortTypes=-1&filter={encoded}"
    )
    payload = json.loads(http_get_text(url, timeout=10))
    rows = payload.get("result", {}).get("data", []) or []
    history = []
    seen_dates = set()
    for row in rows:
        d = str(row.get("DIM_DATE") or "")[:10]
        if not d or d in seen_dates:
            continue
        seen_dates.add(d)
        history.append({
            "date": d,
            "92": parse_float(row.get("V92")),
            "95": parse_float(row.get("V95")),
            "0": parse_float(row.get("V0")),
            "89": parse_float(row.get("V89")),
            "change92": parse_signed_float(row.get("ZDE92")),
            "change95": parse_signed_float(row.get("ZDE95")),
            "change0": parse_signed_float(row.get("ZDE0")),
        })
    history.reverse()
    return history


def fetch_qiyoujiage() -> tuple[dict[str, dict[str, float]], dict[str, Any]]:
    html = http_get_text("http://www.qiyoujiage.com/", timeout=10)
    prices_map: dict[str, dict[str, float]] = {}

    ul_match = re.search(r'<ul[^>]*class="ylist"[^>]*>(.*?)</ul>', html, re.S)
    if ul_match:
        ul_html = ul_match.group(1)
        row_pattern = re.compile(
            r'<li class="t"><a[^>]*>([^<]+)</a></li>'
            r'<li>([^<]+)</li><li>([^<]+)</li><li>([^<]+)</li><li>([^<]+)</li>'
        )
        for m in row_pattern.finditer(ul_html):
            prov = m.group(1).strip()
            p92 = parse_float(m.group(2).strip())
            p95 = parse_float(m.group(3).strip())
            p98 = parse_float(m.group(4).strip())
            p0 = parse_float(m.group(5).strip())
            if prov and p92:
                prices_map[prov] = {
                    "92": p92,
                    "95": p95 or round(p92 + 0.56, 2),
                    "98": p98 or round((p95 or p92 + 0.56) + 1.00, 2),
                    "0": p0 or round(p92 - 0.36, 2),
                }

    next_adj: dict[str, Any] = {
        "dateLabel": "待公布",
        "targetIso": None,
        "direction": "flat",
        "directionLabel": "搁浅/观望",
        "tonChange": 0,
        "literMin": 0.0,
        "literMax": 0.0,
        "summary": "暂未获取到下轮调价预测，请关注发改委调价窗口。",
    }

    notice_m = re.search(r"下次油价.{0,320}?(?:<script|</div>)", html, re.S)
    if notice_m:
        raw_notice = re.sub(r"<[^>]+>", "", notice_m.group(0))
        raw_notice = re.sub(r"\s+", " ", raw_notice).strip()

        date_m = re.search(r"(\d{1,2})月(\d{1,2})日\s*24时", raw_notice)
        if date_m:
            month, day = int(date_m.group(1)), int(date_m.group(2))
            now_cn = datetime.now(CN_TZ)
            year = now_cn.year
            if month == 1 and now_cn.month == 12:
                year += 1
            try:
                target_dt = datetime(year, month, day, 23, 59, 59, tzinfo=CN_TZ) + timedelta(seconds=1)
                next_adj["dateLabel"] = f"{month}月{day}日 24:00"
                next_adj["targetIso"] = target_dt.isoformat()
            except ValueError:
                next_adj["dateLabel"] = f"{month}月{day}日 24:00"

        dir_m = re.search(r"(上调|下调|上涨|下跌|搁浅)\s*(\d+)?\s*元/吨", raw_notice)
        if dir_m:
            word = dir_m.group(1)
            ton = int(dir_m.group(2)) if dir_m.group(2) else 0
            if word in ("上调", "上涨"):
                next_adj["direction"] = "up"
                next_adj["directionLabel"] = "预计上调"
            elif word in ("下调", "下跌"):
                next_adj["direction"] = "down"
                next_adj["directionLabel"] = "预计下调"
            else:
                next_adj["direction"] = "flat"
                next_adj["directionLabel"] = "预计搁浅"
            next_adj["tonChange"] = ton
        elif "搁浅" in raw_notice:
            next_adj["direction"] = "flat"
            next_adj["directionLabel"] = "预计搁浅"

        liters = re.findall(r"(\d+\.\d+)\s*元/升", raw_notice)
        if len(liters) >= 2:
            vals = sorted([round(float(liters[0]), 2), round(float(liters[1]), 2)])
            next_adj["literMin"] = vals[0]
            next_adj["literMax"] = vals[1]
        elif len(liters) == 1:
            v = round(float(liters[0]), 2)
            next_adj["literMin"] = v
            next_adj["literMax"] = v
        elif next_adj["tonChange"] > 0:
            est_low = round(next_adj["tonChange"] * 0.00073, 2)
            est_high = round(next_adj["tonChange"] * 0.00088, 2)
            next_adj["literMin"] = max(0.01, est_low)
            next_adj["literMax"] = max(est_low, est_high)

        if next_adj["direction"] == "up" and next_adj["tonChange"]:
            next_adj["summary"] = (
                f"预计上调 {next_adj['tonChange']} 元/吨"
                f"（折合每升上涨约 {next_adj['literMin']:.2f}~{next_adj['literMax']:.2f} 元）"
            )
        elif next_adj["direction"] == "down" and next_adj["tonChange"]:
            next_adj["summary"] = (
                f"预计下调 {next_adj['tonChange']} 元/吨"
                f"（折合每升下跌约 {next_adj['literMin']:.2f}~{next_adj['literMax']:.2f} 元）"
            )
        else:
            next_adj["summary"] = "目前调价幅度未达50元/吨红线，预计本轮搁浅（不作调整）"

    return prices_map, _normalize_next_adjustment(next_adj)



_CN_OIL_OFF_RANGES = (
    ("2025-01-01", "2025-01-01"), ("2025-01-28", "2025-02-04"), ("2025-04-04", "2025-04-06"),
    ("2025-05-01", "2025-05-05"), ("2025-05-31", "2025-06-02"), ("2025-10-01", "2025-10-08"),
    ("2026-01-01", "2026-01-03"), ("2026-02-15", "2026-02-23"), ("2026-04-04", "2026-04-06"),
    ("2026-05-01", "2026-05-05"), ("2026-06-19", "2026-06-21"), ("2026-09-25", "2026-09-27"),
    ("2026-10-01", "2026-10-07"),
    ("2027-01-01", "2027-01-03"), ("2027-02-05", "2027-02-13"), ("2027-04-03", "2027-04-05"),
    ("2027-05-01", "2027-05-05"), ("2027-06-09", "2027-06-09"), ("2027-09-15", "2027-09-15"),
    ("2027-10-01", "2027-10-07"),
    ("2028-01-01", "2028-01-03"), ("2028-01-25", "2028-02-02"), ("2028-04-02", "2028-04-04"),
    ("2028-05-01", "2028-05-05"), ("2028-05-27", "2028-05-29"), ("2028-10-01", "2028-10-08"),
)
_CN_OIL_WORK_DAYS = frozenset({
    "2025-01-26", "2025-02-08", "2025-04-27", "2025-09-28", "2025-10-11",
    "2026-01-04", "2026-02-14", "2026-02-28", "2026-05-09", "2026-09-20", "2026-10-10",
    "2027-01-31", "2027-02-14", "2027-05-08", "2027-09-26", "2027-10-09",
    "2028-01-22", "2028-02-05", "2028-04-01", "2028-04-29", "2028-09-30", "2028-10-14",
})
_CN_OIL_OFF_DAYS: set[str] = set()
for _s, _e in _CN_OIL_OFF_RANGES:
    _c = datetime.strptime(_s, "%Y-%m-%d").date()
    _end = datetime.strptime(_e, "%Y-%m-%d").date()
    while _c <= _end:
        _CN_OIL_OFF_DAYS.add(_c.isoformat())
        _c += timedelta(days=1)


def _is_cn_workday(d) -> bool:
    ds = d.isoformat()
    if ds in _CN_OIL_WORK_DAYS:
        return True
    if ds in _CN_OIL_OFF_DAYS:
        return False
    return d.weekday() < 5


def _add_cn_workdays(d, n: int):
    cur = d
    added = 0
    while added < n:
        cur += timedelta(days=1)
        if _is_cn_workday(cur):
            added += 1
    return cur


def _normalize_next_adjustment(next_adj: dict[str, Any]) -> dict[str, Any]:
    """Ensure nextAdjustment never serves an expired upstream countdown (auto-advance by 10 CN workdays)."""
    if not isinstance(next_adj, dict):
        return next_adj
    iso = next_adj.get("targetIso")
    if not iso:
        return next_adj
    try:
        target_dt = datetime.fromisoformat(str(iso))
        if target_dt.tzinfo is None:
            target_dt = target_dt.replace(tzinfo=CN_TZ)
    except Exception:
        return next_adj
    now_cn = datetime.now(CN_TZ)
    if target_dt > now_cn:
        return next_adj
    prev_label = str(next_adj.get("dateLabel") or "")
    # target_dt is next-day 00:00 (representing prev_day 24:00)
    win_day = (target_dt - timedelta(seconds=1)).date()
    guard = 0
    while guard < 12:
        win_day = _add_cn_workdays(win_day, 10)
        cand_dt = datetime(win_day.year, win_day.month, win_day.day, 23, 59, 59, tzinfo=CN_TZ) + timedelta(seconds=1)
        if cand_dt > now_cn:
            rolled = dict(next_adj)
            rolled["dateLabel"] = f"{win_day.month}月{win_day.day}日 24:00"
            rolled["targetIso"] = cand_dt.isoformat()
            rolled["direction"] = "flat"
            rolled["directionLabel"] = "新一轮监测中"
            rolled["tonChange"] = 0
            rolled["literMin"] = 0.0
            rolled["literMax"] = 0.0
            prev_hint = f"上轮窗口（{prev_label}）已结束/搁浅，" if prev_label else "上轮窗口已结束，"
            rolled["summary"] = f"{prev_hint}新一轮调价周期按10个工作日监测中，预计 {win_day.month}月{win_day.day}日 24:00 开启（等待机构更新测算）"
            return rolled
        guard += 1
    return next_adj


# =============================================================================
# Upstream Fetchers: Gold
# =============================================================================
def fetch_gold_spot_quotes() -> dict[str, dict[str, Any]]:
    secids = "118.AU9999,113.aum,122.XAU,101.GC00Y,133.USDCNH"
    url = (
        "https://push2.eastmoney.com/api/qt/ulist.np/get"
        f"?fltt=2&invt=2&fields=f12,f13,f14,f2,f3,f4,f15,f16,f17,f18&secids={secids}"
    )
    data = json.loads(http_get_text(url, timeout=8))
    diff = data.get("data", {}).get("diff") or []
    quotes: dict[str, dict[str, Any]] = {}
    for row in diff:
        code = str(row.get("f12") or "")
        quotes[code] = {
            "code": code,
            "name": row.get("f14") or code,
            "price": parse_float(row.get("f2")) or 0.0,
            "pct": parse_signed_float(row.get("f3")),
            "change": parse_signed_float(row.get("f4")),
            "high": parse_float(row.get("f15")) or 0.0,
            "low": parse_float(row.get("f16")) or 0.0,
            "open": parse_float(row.get("f17")) or 0.0,
            "prevClose": parse_float(row.get("f18")) or 0.0,
        }
    return quotes


def fetch_gold_kline(limit: int = 18) -> list[dict[str, Any]]:
    # Primary: Sina Finance SHFE Gold main contract (AU0) daily K-line (rock-solid)
    try:
        url = (
            "https://stock2.finance.sina.com.cn/futures/api/jsonp.php/"
            "var=/InnerFuturesNewService.getDailyKLine?symbol=AU0"
        )
        raw = http_get_text(url, timeout=10)
        m = re.search(r"\[.*\]", raw, re.S)
        if m:
            rows = json.loads(m.group(0))
            tail = rows[-(limit + 1):]
            result = []
            prev_close = None
            for item in tail:
                close_p = parse_float(item.get("c"))
                if not close_p:
                    continue
                delta = round(close_p - prev_close, 2) if prev_close else 0.0
                prev_close = close_p
                result.append({
                    "date": str(item.get("d") or "")[:10],
                    "open": parse_float(item.get("o")) or close_p,
                    "close": close_p,
                    "high": parse_float(item.get("h")) or close_p,
                    "low": parse_float(item.get("l")) or close_p,
                    "delta": delta,
                })
            if result:
                return result[-limit:]
    except Exception as exc:
        log.warning("Sina gold kline failed: %s", exc)

    # Fallback: Eastmoney push2his
    try:
        url = (
            "https://push2his.eastmoney.com/api/qt/stock/kline/get"
            f"?secid=118.AU9999&fields1=f1,f2,f3&fields2=f51,f52,f53,f54,f55"
            f"&klt=101&fqt=0&end=20500101&lmt={limit}"
        )
        data = json.loads(http_get_text(url, timeout=8))
        klines = data.get("data", {}).get("klines") or []
        result = []
        prev_close = None
        for line in klines:
            parts = line.split(",")
            if len(parts) < 5:
                continue
            close_p = parse_float(parts[2])
            if not close_p:
                continue
            delta = round(close_p - prev_close, 2) if prev_close else 0.0
            prev_close = close_p
            result.append({
                "date": parts[0],
                "open": parse_float(parts[1]) or close_p,
                "close": close_p,
                "high": parse_float(parts[3]) or close_p,
                "low": parse_float(parts[4]) or close_p,
                "delta": delta,
            })
        if result:
            return result
    except Exception as exc:
        log.warning("Eastmoney gold kline fallback failed: %s", exc)
    return []


def fetch_jewelry_brands(base_au9999: float) -> list[dict[str, Any]]:
    brands: list[dict[str, Any]] = []
    html = ""
    try:
        html = http_get_text("http://www.huangjinjiage.cn/", timeout=8)
    except Exception as exc:
        log.warning("Jewelry page fetch failed: %s", exc)

    for key, display_name, accent in JEWELRY_BRAND_NAMES:
        price = None
        if html:
            m = re.search(key + r".{0,120}?(\d{3,4}(?:\.\d+)?)", html, re.S)
            if m:
                v = parse_float(m.group(1))
                # Sanity check: jewelry gold > base_au9999 * 1.05 and < base_au9999 * 2.2
                if v and base_au9999 * 1.02 <= v <= base_au9999 * 2.4:
                    price = v
        if price is None and base_au9999 > 0:
            price = round(base_au9999 * 1.38, 0)
        brands.append({
            "id": key,
            "name": display_name if display_name != "Chow Tai Fook" and display_name != "Lao Feng Xiang" and display_name != "Chow Sang Sang" else key,
            "price": price or 0.0,
            "accent": accent,
            "purity": "足金999",
        })
    return brands


# =============================================================================
# Upstream Fetchers: Global Stocks
# =============================================================================
TENCENT_STOCK_MAP: dict[str, str] = {
    "sh000001": "1.000001",
    "sz399001": "0.399001",
    "sz399006": "0.399006",
    "sh000300": "1.000300",
    "sh000688": "1.000688",
    "hkHSI": "100.HSI",
    "hkHSTECH": "124.HSTECH",
    "usNDX": "100.NDX",
    "usINX": "100.SPX",
    "usDJI": "100.DJIA",
    "gzN225": "100.N225",
    "gzKS11": "100.KS11",
    "gzGDAXI": "100.GDAXI",
    "gzFTSE": "100.FTSE",
    "gzFCHI": "100.FCHI",
}


def fetch_tencent_stocks_all() -> dict[str, dict[str, Any]]:
    codes = ",".join(TENCENT_STOCK_MAP.keys())
    raw = http_get_text(f"https://qt.gtimg.cn/q={codes}", timeout=8)
    out: dict[str, dict[str, Any]] = {}
    for line in raw.strip().splitlines():
        if "~" not in line or "=" not in line:
            continue
        lhs = line.split("=", 1)[0].strip()
        key = lhs[2:] if lhs.startswith("v_") else lhs
        secid = TENCENT_STOCK_MAP.get(key)
        if not secid:
            continue
        p = line.split("~")
        if key.startswith("gz"):
            # Compact global format: code~name~time~price~change~pct~region~
            if len(p) < 6:
                continue
            price = parse_float(p[3])
            if not price:
                continue
            chg = parse_signed_float(p[4])
            pct = parse_signed_float(p[5])
            prev_c = round(price - chg, 2)
            out[secid] = {
                "price": price,
                "prevClose": prev_c,
                "open": prev_c,
                "change": chg,
                "pct": pct,
                "high": max(price, prev_c),
                "low": min(price, prev_c),
            }
        else:
            if len(p) < 35:
                continue
            price = parse_float(p[3])
            if not price:
                continue
            out[secid] = {
                "price": price,
                "prevClose": parse_float(p[4]) or price,
                "open": parse_float(p[5]) or price,
                "change": parse_signed_float(p[31]),
                "pct": parse_signed_float(p[32]),
                "high": parse_float(p[33]) or price,
                "low": parse_float(p[34]) or price,
            }
    return out


def fetch_global_stocks() -> list[dict[str, Any]]:
    # Primary: Tencent Finance qt.gtimg.cn (all 15 global indices in 1 ultra-stable request)
    by_key: dict[str, dict[str, Any]] = {}
    try:
        by_key = fetch_tencent_stocks_all()
    except Exception as exc:
        log.warning("Tencent global stocks fetch failed: %s", exc)

    # Fallback: Eastmoney push2 if Tencent missed anything
    if len(by_key) < len(GLOBAL_INDICES_SPEC):
        secids = ",".join(spec["secid"] for spec in GLOBAL_INDICES_SPEC)
        url = (
            "https://push2.eastmoney.com/api/qt/ulist.np/get"
            f"?fltt=2&invt=2&fields=f12,f13,f14,f2,f3,f4,f15,f16,f17,f18&secids={secids}"
        )
        try:
            data = json.loads(http_get_text(url, timeout=8))
            for row in (data.get("data", {}).get("diff") or []):
                p = parse_float(row.get("f2"))
                if not p:
                    continue
                k = f"{row.get('f13')}.{row.get('f12')}"
                if k not in by_key:
                    by_key[k] = {
                        "price": p,
                        "pct": parse_signed_float(row.get("f3")),
                        "change": parse_signed_float(row.get("f4")),
                        "high": parse_float(row.get("f15")) or p,
                        "low": parse_float(row.get("f16")) or p,
                        "open": parse_float(row.get("f17")) or p,
                        "prevClose": parse_float(row.get("f18")) or p,
                    }
        except Exception as exc:
            log.warning("Eastmoney stocks fallback failed: %s", exc)

    items: list[dict[str, Any]] = []
    for spec in GLOBAL_INDICES_SPEC:
        row = by_key.get(spec["secid"])
        if not row:
            continue
        is_open, status_label = get_market_status(spec["region"])
        idx_meta = INDEX_STOCK_MAP.get(spec["secid"], {})
        items.append({
            "secid": spec["secid"],
            "qcode": idx_meta.get("qcode", ""),
            "code": spec["code"],
            "name": spec["name"],
            "en": spec["en"],
            "region": spec["region"],
            "regionLabel": spec["regionLabel"],
            "flag": spec["flag"],
            "desc": idx_meta.get("desc", ""),
            "relatedStocks": idx_meta.get("stocks", []),
            "price": row["price"],
            "pct": row["pct"],
            "change": row["change"],
            "high": row["high"],
            "low": row["low"],
            "open": row["open"],
            "prevClose": row["prevClose"],
            "isOpen": is_open,
            "statusLabel": status_label,
        })
    return items


def parse_tencent_equity_line(line: str, spec: dict[str, Any] | None = None) -> dict[str, Any] | None:
    if "~" not in line or "=" not in line:
        return None
    lhs = line.split("=", 1)[0].strip()
    qcode = lhs[2:] if lhs.startswith("v_") else lhs
    p = line.split("~")
    if qcode.startswith("gz"):
        if len(p) < 6:
            return None
        price = parse_float(p[3])
        if not price:
            return None
        chg = parse_signed_float(p[4])
        pct = parse_signed_float(p[5])
        prev_c = round(price - chg, 2)
        return {
            "qcode": qcode,
            "code": (spec or {}).get("code", qcode[2:]),
            "name": (spec or {}).get("name") or p[1],
            "price": price,
            "prevClose": prev_c,
            "open": prev_c,
            "change": chg,
            "pct": pct,
            "high": max(price, prev_c),
            "low": min(price, prev_c),
            "currency": "",
            "quoteTime": p[2] if len(p) > 2 else "",
        }

    if len(p) < 35:
        return None
    price = parse_float(p[3])
    if not price:
        return None

    is_cn = qcode.startswith(("sh", "sz"))
    is_hk = qcode.startswith("hk")
    is_us = qcode.startswith("us")

    raw_turnover = parse_float(p[37]) if len(p) > 37 else None
    turnover_yi = None
    if raw_turnover is not None:
        turnover_yi = round(raw_turnover / 10000.0, 2) if is_cn else round(raw_turnover / 1e8, 2)

    market_cap_yi = parse_float(p[45]) if len(p) > 45 else None
    pe = parse_float(p[39]) if len(p) > 39 else None
    turnover_rate = parse_float(p[38]) if len(p) > 38 else None
    amplitude = parse_float(p[43]) if len(p) > 43 else None
    volume = parse_float(p[36]) if len(p) > 36 else None

    region = (spec or {}).get("region") or ("cn" if is_cn else "hk" if is_hk else "us")
    is_open, status_label = get_market_status(region)
    currency = (spec or {}).get("currency") or ("¥" if is_cn else "HK$" if is_hk else "$")

    out: dict[str, Any] = {
        "qcode": qcode,
        "code": (spec or {}).get("code") or p[2].split(".")[0],
        "fullCode": p[2] if len(p) > 2 else qcode,
        "name": (spec or {}).get("name") or p[1],
        "market": (spec or {}).get("market") or ("cn" if is_cn else "hk" if is_hk else "us"),
        "marketLabel": (spec or {}).get("marketLabel") or ("A股" if is_cn else "港股" if is_hk else "美股"),
        "region": region,
        "sector": (spec or {}).get("sector", ""),
        "currency": currency,
        "featured": bool((spec or {}).get("featured", False)),
        "price": price,
        "prevClose": parse_float(p[4]) or price,
        "open": parse_float(p[5]) or price,
        "change": parse_signed_float(p[31]),
        "pct": parse_signed_float(p[32]),
        "high": parse_float(p[33]) or price,
        "low": parse_float(p[34]) or price,
        "volume": volume,
        "turnoverYi": turnover_yi,
        "turnoverRate": turnover_rate,
        "amplitude": amplitude,
        "pe": pe,
        "marketCapYi": round(market_cap_yi, 2) if market_cap_yi else None,
        "quoteTime": p[30] if len(p) > 30 else "",
        "isOpen": is_open,
        "statusLabel": status_label,
    }
    if is_cn and len(p) > 48:
        out["pb"] = parse_float(p[46])
        out["limitUp"] = parse_float(p[47])
        out["limitDown"] = parse_float(p[48])
    elif (is_hk or is_us) and len(p) > 49:
        out["enName"] = p[46] if len(p) > 46 else ""
        out["high52w"] = parse_float(p[48])
        out["low52w"] = parse_float(p[49])
    return out


def fetch_major_stocks() -> list[dict[str, Any]]:
    codes = ",".join(s["qcode"] for s in MAJOR_STOCKS_SPEC)
    raw = http_get_text(f"https://qt.gtimg.cn/q={codes}", timeout=8)
    by_qcode: dict[str, dict[str, Any]] = {}
    for line in raw.strip().splitlines():
        if "=" not in line:
            continue
        lhs = line.split("=", 1)[0].strip()
        qcode = lhs[2:] if lhs.startswith("v_") else lhs
        spec = MAJOR_STOCKS_BY_QCODE.get(qcode)
        if not spec:
            continue
        parsed = parse_tencent_equity_line(line, spec)
        if parsed:
            by_qcode[qcode] = parsed
    return [by_qcode[s["qcode"]] for s in MAJOR_STOCKS_SPEC if s["qcode"] in by_qcode]


def fetch_symbol_kline(qcode: str, full_code: str = "", count: int = 30) -> list[dict[str, Any]]:
    if qcode.startswith("gz"):
        return []
    try:
        if qcode.startswith("us"):
            sym = f"us{full_code}" if (full_code and "." in full_code) else qcode
            url = f"https://web.ifzq.gtimg.cn/appstock/app/usfqkline/get?param={urllib.parse.quote(sym)},day,,,{count},qfq"
            key_candidates = [sym, qcode]
        else:
            url = f"https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param={urllib.parse.quote(qcode)},day,,,{count},qfq"
            key_candidates = [qcode]
        data = json.loads(http_get_text(url, timeout=8))
        droot = data.get("data") or {}
        node = None
        for k in key_candidates:
            if isinstance(droot, dict) and k in droot:
                node = droot[k]
                break
        if node is None and isinstance(droot, dict) and droot:
            node = next(iter(droot.values()))
        if not isinstance(node, dict):
            return []
        rows = node.get("qfqday") or node.get("day") or []
        out: list[dict[str, Any]] = []
        prev_c = None
        for r in rows[-count:]:
            if len(r) < 5:
                continue
            o = parse_float(r[1])
            c = parse_float(r[2])
            h = parse_float(r[3])
            l = parse_float(r[4])
            v = parse_float(r[5]) if len(r) > 5 else 0.0
            if c is None:
                continue
            delta = round(c - prev_c, 3) if prev_c else 0.0
            pct = round((c - prev_c) / prev_c * 100.0, 2) if prev_c else 0.0
            out.append({
                "date": str(r[0]),
                "open": o or c,
                "close": c,
                "high": h or c,
                "low": l or c,
                "volume": v or 0.0,
                "delta": delta,
                "pct": pct,
            })
            prev_c = c
        return out
    except Exception as exc:
        log.warning("Kline fetch failed for %s: %s", qcode, exc)
        return []


def fetch_symbol_minutes(qcode: str) -> list[dict[str, Any]]:
    if qcode.startswith(("gz", "us")):
        return []
    try:
        url = f"https://web.ifzq.gtimg.cn/appstock/app/minute/query?code={urllib.parse.quote(qcode)}"
        data = json.loads(http_get_text(url, timeout=6))
        droot = data.get("data") or {}
        node = droot.get(qcode) if isinstance(droot, dict) else None
        rows = (((node or {}).get("data") or {}).get("data") or []) if isinstance(node, dict) else []
        out: list[dict[str, Any]] = []
        step = max(1, len(rows) // 120)
        for i, row in enumerate(rows):
            if i % step != 0 and i != len(rows) - 1:
                continue
            parts = str(row).split()
            if len(parts) < 2:
                continue
            t = parts[0]
            price = parse_float(parts[1])
            if price is None:
                continue
            t_fmt = f"{t[:2]}:{t[2:4]}" if len(t) >= 4 else t
            out.append({"time": t_fmt, "price": price})
        return out if len(out) >= 3 else []
    except Exception as exc:
        log.warning("Minute fetch failed for %s: %s", qcode, exc)
        return []


# =============================================================================
# Upstream Fetchers: Baidu / Douyin / Weibo Hot Search
# =============================================================================
def fetch_baidu_hot(limit: int = 30) -> list[dict[str, Any]]:
    url = "https://top.baidu.com/api/board?platform=wise&tab=realtime"
    data = json.loads(http_get_text(url, timeout=8))
    cards = data.get("data", {}).get("cards") or []
    raw_items = []
    if cards and cards[0].get("content"):
        raw_items = cards[0]["content"][0].get("content") or []

    tag_map = {"1": "新", "2": "商", "3": "热", "4": "沸", "5": "爆"}
    out = []
    rank = 0
    for item in raw_items:
        word = str(item.get("word") or "").strip()
        if not word:
            continue
        is_top = bool(item.get("isTop"))
        if not is_top:
            rank += 1
        tag_code = str(item.get("hotTag") or "0")
        tag = "置顶" if is_top else tag_map.get(tag_code, "")
        encoded_word = urllib.parse.quote(word)
        pc_link = f"https://www.baidu.com/s?wd={encoded_word}&sa=fyb_news"
        raw_url = str(item.get("url") or "").strip()
        mobile_link = (
            raw_url
            if raw_url.startswith("https://m.baidu.com/") or raw_url.startswith("http://m.baidu.com/")
            else f"https://m.baidu.com/s?word={encoded_word}&sa=fyb_news"
        )
        heat_val = item.get("hotScore") or 0
        out.append({
            "rank": 0 if is_top else rank,
            "isTop": is_top,
            "title": word,
            "desc": str(item.get("desc") or "").strip()[:80],
            "heat": format_heat(heat_val),
            "tag": tag,
            "url": pc_link,
            "mobileUrl": mobile_link,
        })
        if len(out) >= limit:
            break
    return out


def fetch_douyin_hot(limit: int = 30) -> list[dict[str, Any]]:
    url = "https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/"
    data = json.loads(http_get_text(url, timeout=8))
    words = data.get("word_list") or []
    label_map = {1: "新", 2: "荐", 3: "热", 4: "爆", 5: "首发", 8: "独家"}
    out = []
    for idx, item in enumerate(words[:limit], start=1):
        word = str(item.get("word") or "").strip()
        if not word:
            continue
        lbl = label_map.get(int(item.get("label") or 0), "")
        out.append({
            "rank": idx,
            "isTop": False,
            "title": word,
            "desc": "",
            "heat": format_heat(item.get("hot_value")),
            "tag": lbl,
            "url": f"https://www.douyin.com/search/{urllib.parse.quote(word)}",
        })
    return out


def fetch_weibo_hot(limit: int = 30) -> list[dict[str, Any]]:
    url = "https://weibo.com/ajax/side/hotSearch"
    data = json.loads(http_get_text(url, {"Referer": "https://weibo.com/"}, timeout=8))
    d = data.get("data") or {}
    out = []

    # Optional pinned gov hot item
    hotgovs = d.get("hotgovs") or []
    if hotgovs:
        g0 = hotgovs[0]
        w = str(g0.get("word") or g0.get("name") or "").strip("# ")
        if w:
            out.append({
                "rank": 0,
                "isTop": True,
                "title": w,
                "desc": "",
                "heat": "",
                "tag": "置顶",
                "url": f"https://s.weibo.com/weibo?q={urllib.parse.quote('#' + w + '#')}",
            })

    realtime = d.get("realtime") or []
    rank = 0
    for item in realtime:
        if item.get("is_ad") or item.get("ad_channel"):
            continue
        word = str(item.get("word") or item.get("note") or "").strip()
        if not word:
            continue
        rank += 1
        tag = str(item.get("label_name") or item.get("icon_desc") or "").strip()
        if tag in ("商", "荐"):
            continue
        out.append({
            "rank": rank,
            "isTop": False,
            "title": word,
            "desc": str(item.get("category") or "").strip(),
            "heat": format_heat(item.get("num")),
            "tag": tag,
            "url": f"https://s.weibo.com/weibo?q={urllib.parse.quote(word)}",
        })
        if len(out) >= limit:
            break
    return out


# =============================================================================
# Unified Data Store with Independent TTL Caches
# =============================================================================
class MarketHubStore:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        # Oil state
        self._provinces: dict[str, dict[str, Any]] = {}
        self._next_adjustment: dict[str, Any] = {}
        self._adjust_date: str = ""
        self._oil_updated_at: float = 0.0
        self._oil_sources_ok: list[str] = []
        self._history_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
        # Gold state
        self._gold_quotes: dict[str, dict[str, Any]] = {}
        self._gold_spot_ts: float = 0.0
        self._gold_kline: list[dict[str, Any]] = []
        self._gold_jewelry: list[dict[str, Any]] = []
        self._gold_meta_ts: float = 0.0
        # Stocks state
        self._stocks: list[dict[str, Any]] = []
        self._major_stocks: list[dict[str, Any]] = []
        self._stocks_ts: float = 0.0
        self._stock_detail_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        # Hot search state
        self._hot: dict[str, list[dict[str, Any]]] = {"baidu": [], "douyin": [], "weibo": []}
        self._hot_ts: float = 0.0
        # Refresh rate limit
        self._last_manual_refresh: float = 0.0
        self._load_disk_cache()

    def _load_disk_cache(self) -> None:
        if not CACHE_FILE.exists():
            return
        try:
            data = json.loads(CACHE_FILE.read_text(encoding="utf-8"))
            self._provinces = data.get("provinces", {})
            self._next_adjustment = data.get("nextAdjustment", {})
            self._adjust_date = data.get("adjustDate", "")
            self._oil_updated_at = float(data.get("updatedAt", 0))
            self._oil_sources_ok = data.get("sourcesOk", [])
            if data.get("stocks"):
                self._stocks = data["stocks"]
                self._stocks_ts = float(data.get("stocksTs", 0))
            if data.get("majorStocks"):
                self._major_stocks = data["majorStocks"]
            if data.get("goldQuotes"):
                self._gold_quotes = data["goldQuotes"]
                self._gold_spot_ts = float(data.get("goldSpotTs", 0))
            if data.get("goldKline"):
                self._gold_kline = data["goldKline"]
            if data.get("goldJewelry"):
                self._gold_jewelry = data["goldJewelry"]
            log.info("Loaded disk cache (provinces=%d, stocks=%d)", len(self._provinces), len(self._stocks))
        except Exception as exc:
            log.warning("Failed to load disk cache: %s", exc)

    def _save_disk_cache(self) -> None:
        try:
            payload = {
                "provinces": self._provinces,
                "nextAdjustment": _normalize_next_adjustment(self._next_adjustment),
                "adjustDate": self._adjust_date,
                "updatedAt": self._oil_updated_at,
                "sourcesOk": self._oil_sources_ok,
                "stocks": self._stocks,
                "majorStocks": self._major_stocks,
                "stocksTs": self._stocks_ts,
                "goldQuotes": self._gold_quotes,
                "goldSpotTs": self._gold_spot_ts,
                "goldKline": self._gold_kline,
                "goldJewelry": self._gold_jewelry,
            }
            tmp = CACHE_FILE.with_suffix(".tmp")
            tmp.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
            tmp.replace(CACHE_FILE)
        except Exception as exc:
            log.warning("Failed to save disk cache: %s", exc)

    # --- OIL ---
    def refresh_oil(self, force: bool = False) -> bool:
        now = time.time()
        with self._lock:
            if not force and self._provinces and (now - self._oil_updated_at) < CACHE_TTL_SEC:
                return True

        em_provs, em_date = {}, ""
        qy_provs, next_adj = {}, {}
        sources_ok = []

        try:
            em_provs, em_date = fetch_eastmoney_latest()
            if em_provs:
                sources_ok.append("东方财富数据中心")
        except Exception as exc:
            log.error("Eastmoney oil fetch failed: %s", exc)

        try:
            qy_provs, next_adj = fetch_qiyoujiage()
            if qy_provs:
                sources_ok.append("国内成品油实时行情")
        except Exception as exc:
            log.error("Qiyoujiage fetch failed: %s", exc)

        if not em_provs and not qy_provs:
            return bool(self._provinces)

        merged: dict[str, dict[str, Any]] = {}
        for prov in set(em_provs.keys()) | set(qy_provs.keys()):
            em = em_provs.get(prov)
            qy = qy_provs.get(prov)
            if em:
                entry = json.loads(json.dumps(em))
                if qy and qy.get("98"):
                    entry["prices"]["98"] = qy["98"]
                    for k in ("92", "95", "0"):
                        if not entry["prices"].get(k) and qy.get(k):
                            entry["prices"][k] = qy[k]
                merged[prov] = entry
            elif qy:
                merged[prov] = {
                    "province": prov,
                    "adjustDate": em_date or datetime.now(CN_TZ).strftime("%Y-%m-%d"),
                    "prices": {
                        "92": qy["92"], "95": qy["95"], "98": qy["98"], "0": qy["0"],
                        "89": round(qy["92"] - 0.55, 2),
                    },
                    "changes": {"92": 0.0, "95": 0.0, "98": 0.0, "0": 0.0, "89": 0.0},
                    "prevPrices": {},
                }

        with self._lock:
            self._provinces = merged
            if next_adj:
                self._next_adjustment = next_adj
            if em_date:
                self._adjust_date = em_date
            self._oil_updated_at = time.time()
            self._oil_sources_ok = sources_ok
            self._save_disk_cache()
        return True

    def get_oil_history(self, province: str) -> list[dict[str, Any]]:
        now = time.time()
        with self._lock:
            cached = self._history_cache.get(province)
            if cached and (now - cached[0]) < HISTORY_TTL_SEC:
                return cached[1]
        try:
            hist = fetch_eastmoney_history(province, limit=12)
            if hist:
                with self._lock:
                    self._history_cache[province] = (time.time(), hist)
                return hist
        except Exception as exc:
            log.warning("Oil history fetch failed for %s: %s", province, exc)
        with self._lock:
            cached = self._history_cache.get(province)
            return cached[1] if cached else []

    def resolve_city(self, city_query: str | None) -> tuple[str, str]:
        q = (city_query or "济南").strip()
        q_clean = re.sub(r"(市|省|自治区|特别行政区)$", "", q)
        if q_clean in CITY_TO_PROVINCE:
            prov = CITY_TO_PROVINCE[q_clean]
            city = PROVINCE_CITIES[prov][0] if q_clean == prov else q_clean
            return city, prov
        for c, p in CITY_TO_PROVINCE.items():
            if q_clean and (q_clean in c or c in q_clean):
                return (PROVINCE_CITIES[p][0] if c == p else c), p
        return "济南", "山东"

    def build_oil_brands(self, province: str, base_prices: dict[str, float]) -> list[dict[str, Any]]:
        is_high_comp = province in HIGH_COMPETITION_PROVINCES
        result = []
        for b in BRAND_CATALOG:
            extra = b["extraDiscountHighComp"] if is_high_comp else 0.0
            discounts, net_prices = {}, {}
            for grade in ("92", "95", "98", "0"):
                base = base_prices.get(grade)
                if base is None:
                    continue
                d = round(b["defaultDiscount"][grade] + extra, 2)
                discounts[grade] = d
                net_prices[grade] = round(max(1.0, base - d), 2)
            result.append({
                "id": b["id"], "name": b["name"], "short": b["short"], "en": b["en"],
                "category": b["category"], "categoryLabel": b["categoryLabel"],
                "accent": b["accent"], "badge": b["badge"],
                "discounts": discounts, "netPrices": net_prices,
                "couponHint": b["couponHint"], "memberDay": b["memberDay"],
                "qualityNote": b["qualityNote"], "promoTags": b["promoTags"],
            })
        return result

    def get_city_payload(self, city_query: str | None) -> dict[str, Any]:
        self.refresh_oil(force=False)
        city, province = self.resolve_city(city_query)
        with self._lock:
            prov_data = self._provinces.get(province) or self._provinces.get("山东") or {
                "province": province,
                "adjustDate": datetime.now(CN_TZ).strftime("%Y-%m-%d"),
                "prices": {"92": 7.98, "95": 8.56, "98": 9.56, "0": 7.60, "89": 7.41},
                "changes": {"92": -0.35, "95": -0.38, "98": -0.38, "0": -0.36, "89": -0.33},
                "prevPrices": {},
            }
            all_provs = [
                {
                    "province": p, "capital": PROVINCE_CITIES.get(p, [p])[0],
                    "p92": d["prices"]["92"], "p95": d["prices"]["95"],
                    "p98": d["prices"]["98"], "p0": d["prices"]["0"],
                    "change92": d["changes"]["92"],
                }
                for p, d in self._provinces.items() if p in PROVINCE_CITIES
            ]
            all_provs.sort(key=lambda x: x["p92"])
            next_adj = dict(self._next_adjustment)
            updated_at = self._oil_updated_at
            sources_ok = list(self._oil_sources_ok)

        history = self.get_oil_history(province)
        brands = self.build_oil_brands(province, prov_data["prices"])
        rank_92 = next((i + 1 for i, x in enumerate(all_provs) if x["province"] == province), None)
        avg_92 = round(sum(x["p92"] for x in all_provs) / len(all_provs), 2) if all_provs else prov_data["prices"]["92"]
        updated_str = (
            datetime.fromtimestamp(updated_at, tz=CN_TZ).strftime("%Y-%m-%d %H:%M:%S")
            if updated_at else now_cn_str()
        )
        return {
            "city": city, "province": province,
            "isHighCompetition": province in HIGH_COMPETITION_PROVINCES,
            "adjustDate": prov_data.get("adjustDate", ""),
            "updatedAt": updated_str, "updatedTs": int(updated_at or time.time()),
            "prices": prov_data["prices"], "changes": prov_data["changes"],
            "prevPrices": prov_data.get("prevPrices", {}),
            "nationalAvg92": avg_92, "rank92": rank_92, "totalProvinces": len(all_provs),
            "nextAdjustment": next_adj, "brands": brands, "history": history,
            "provinces": all_provs, "sources": sources_ok or ["缓存快照"],
        }

    # --- GOLD ---
    def get_gold_payload(self, force: bool = False) -> dict[str, Any]:
        now = time.time()
        need_spot = force or not self._gold_quotes or (now - self._gold_spot_ts) >= GOLD_SPOT_TTL_SEC
        need_meta = force or not self._gold_kline or (now - self._gold_meta_ts) >= GOLD_META_TTL_SEC

        if need_spot:
            try:
                quotes = fetch_gold_spot_quotes()
                if quotes:
                    with self._lock:
                        self._gold_quotes = quotes
                        self._gold_spot_ts = time.time()
            except Exception as exc:
                log.warning("Gold spot fetch failed: %s", exc)

        base_au = self._gold_quotes.get("AU9999", {}).get("price") or 780.0
        if need_meta:
            kl: list[dict[str, Any]] = []
            jb: list[dict[str, Any]] = []
            try:
                kl = fetch_gold_kline(18)
            except Exception as exc:
                log.warning("Gold kline fetch error: %s", exc)
            try:
                jb = fetch_jewelry_brands(base_au)
            except Exception as exc:
                log.warning("Gold jewelry fetch error: %s", exc)
            with self._lock:
                if kl:
                    self._gold_kline = kl
                if jb:
                    self._gold_jewelry = jb
                if kl or jb:
                    self._gold_meta_ts = time.time()

        with self._lock:
            q = dict(self._gold_quotes)
            kline = list(self._gold_kline)
            jewelry = list(self._gold_jewelry)
            ts = self._gold_spot_ts or time.time()

        au = q.get("AU9999") or {"price": 782.49, "pct": 0.0, "change": 0.0, "high": 782.49, "low": 782.49}
        aum = q.get("aum") or {"price": au["price"], "pct": 0.0, "change": 0.0}
        xau = q.get("XAU") or {"price": 3648.0, "pct": 0.0, "change": 0.0}
        comex = q.get("GC00Y") or {"price": 3670.0, "pct": 0.0, "change": 0.0}
        usdcnh = q.get("USDCNH") or {"price": 6.67, "pct": 0.0, "change": 0.0}

        au_price = au["price"]
        xau_rmb_g = round((xau["price"] * usdcnh["price"]) / 31.1034768, 2) if xau["price"] and usdcnh["price"] else au_price
        bank_bar = round(au_price + 14.0, 2)
        recycle = round(max(1.0, au_price - 12.0), 2)
        jewelry_avg = (
            round(sum(j["price"] for j in jewelry if j["price"] > 0) / max(1, len([j for j in jewelry if j["price"] > 0])), 1)
            if jewelry else round(au_price * 1.38, 1)
        )

        channels = [
            {
                "id": "sge", "name": "上海金 Au99.99", "tag": "国内大盘",
                "price": au_price, "desc": "上海黄金交易所现货实时基准价",
                "defaultCraftFee": 0,
            },
            {
                "id": "intl_gram", "name": "实时国际金价(克)", "tag": "国际折算",
                "price": xau_rmb_g, "desc": f"伦敦金 ${xau['price']:.1f}/盎司 × 汇率 {usdcnh['price']:.4f} ÷ 31.1035",
                "defaultCraftFee": 0,
            },
            {
                "id": "bank", "name": "银行投资金条", "tag": "理财/攒金",
                "price": bank_bar, "desc": "四大行/招行投资金条参考价（大盘+约14元）",
                "defaultCraftFee": 0,
            },
            {
                "id": "recycle", "name": "黄金回收变现", "tag": "卖金变现",
                "price": recycle, "desc": "足金999主流渠道回收参考价（大盘-约12元）",
                "defaultCraftFee": 0,
            },
            {
                "id": "jewelry", "name": "品牌首饰足金", "tag": "金店零售",
                "price": jewelry_avg, "desc": "周大福/老凤祥/周生生等品牌均价（不含工费）",
                "defaultCraftFee": 35,
            },
        ]

        return {
            "updatedAt": datetime.fromtimestamp(ts, tz=CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
            "updatedTs": int(ts),
            "benchmarks": {
                "au9999": au,
                "shfe": aum,
                "xau": {**xau, "rmbPerGram": xau_rmb_g},
                "comex": comex,
                "usdcnh": usdcnh,
            },
            "channels": channels,
            "jewelryBrands": jewelry,
            "history": kline,
            "sources": ["东方财富实时贵金属", "主流金店实时挂牌"],
        }

    # --- STOCKS ---
    def get_stocks_payload(self, force: bool = False) -> dict[str, Any]:
        now = time.time()
        need_fetch = force or not self._stocks or not self._major_stocks or (now - self._stocks_ts) >= STOCKS_TTL_SEC
        if need_fetch:
            indices_res: list[dict[str, Any]] = []
            major_res: list[dict[str, Any]] = []
            with ThreadPoolExecutor(max_workers=2) as pool:
                f_idx = pool.submit(fetch_global_stocks)
                f_maj = pool.submit(fetch_major_stocks)
                try:
                    indices_res = f_idx.result(timeout=10)
                except Exception as exc:
                    log.warning("Global indices fetch failed: %s", exc)
                try:
                    major_res = f_maj.result(timeout=10)
                except Exception as exc:
                    log.warning("Major stocks fetch failed: %s", exc)

            if indices_res or major_res:
                with self._lock:
                    if indices_res:
                        self._stocks = indices_res
                    if major_res:
                        self._major_stocks = major_res
                    self._stocks_ts = time.time()
                    self._save_disk_cache()

        with self._lock:
            items = list(self._stocks)
            major_items = list(self._major_stocks)
            ts = self._stocks_ts or time.time()

        up_cnt = sum(1 for x in items if x["pct"] > 0)
        down_cnt = sum(1 for x in items if x["pct"] < 0)
        flat_cnt = len(items) - up_cnt - down_cnt
        best = max(items, key=lambda x: x["pct"]) if items else None
        worst = min(items, key=lambda x: x["pct"]) if items else None

        m_up = sum(1 for x in major_items if x["pct"] > 0)
        m_down = sum(1 for x in major_items if x["pct"] < 0)
        m_best = max(major_items, key=lambda x: x["pct"]) if major_items else None
        m_worst = min(major_items, key=lambda x: x["pct"]) if major_items else None

        return {
            "updatedAt": datetime.fromtimestamp(ts, tz=CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
            "updatedTs": int(ts),
            "summary": {
                "total": len(items),
                "up": up_cnt,
                "down": down_cnt,
                "flat": flat_cnt,
                "best": {"name": best["name"], "pct": best["pct"]} if best else None,
                "worst": {"name": worst["name"], "pct": worst["pct"]} if worst else None,
            },
            "majorSummary": {
                "total": len(major_items),
                "up": m_up,
                "down": m_down,
                "flat": len(major_items) - m_up - m_down,
                "best": {"name": m_best["name"], "pct": m_best["pct"], "qcode": m_best["qcode"]} if m_best else None,
                "worst": {"name": m_worst["name"], "pct": m_worst["pct"], "qcode": m_worst["qcode"]} if m_worst else None,
            },
            "indices": items,
            "majorStocks": major_items,
            "sources": ["腾讯财经全球指数与主流上市股实时行情"],
        }

    def get_stock_detail(self, qcode: str, force: bool = False) -> dict[str, Any]:
        qcode = (qcode or "").strip()
        if not re.match(r"^(sh|sz|hk|us|gz)[A-Za-z0-9._-]+$", qcode):
            raise ValueError("无效的股票或指数代码")

        now = time.time()
        with self._lock:
            cached = self._stock_detail_cache.get(qcode)
            if not force and cached and (now - cached[0]) < STOCKS_TTL_SEC:
                return cached[1]

        spec = MAJOR_STOCKS_BY_QCODE.get(qcode)
        if not spec:
            for idx_spec in GLOBAL_INDICES_SPEC:
                im = INDEX_STOCK_MAP.get(idx_spec["secid"], {})
                if im.get("qcode") == qcode:
                    spec = {
                        "qcode": qcode,
                        "code": idx_spec["code"],
                        "name": idx_spec["name"],
                        "market": "index",
                        "marketLabel": f"{idx_spec['regionLabel']}指数",
                        "region": idx_spec["region"],
                        "sector": im.get("desc", ""),
                        "currency": "",
                    }
                    break

        raw = http_get_text(f"https://qt.gtimg.cn/q={urllib.parse.quote(qcode)}", timeout=8)
        quote = parse_tencent_equity_line(raw.strip().splitlines()[0], spec) if raw.strip() else None
        if not quote:
            raise ValueError("暂未查询到该标的实时行情")

        full_code = quote.get("fullCode", "")
        with ThreadPoolExecutor(max_workers=2) as pool:
            f_kl = pool.submit(fetch_symbol_kline, qcode, full_code, 30)
            f_mn = pool.submit(fetch_symbol_minutes, qcode)
            kline = f_kl.result(timeout=10)
            minutes = f_mn.result(timeout=8)

        payload = {
            "quote": quote,
            "kline": kline,
            "minutes": minutes,
            "updatedAt": now_cn_str(),
        }
        with self._lock:
            self._stock_detail_cache[qcode] = (time.time(), payload)
            if len(self._stock_detail_cache) > 120:
                oldest = sorted(self._stock_detail_cache.items(), key=lambda kv: kv[1][0])[:40]
                for k, _ in oldest:
                    self._stock_detail_cache.pop(k, None)
        return payload

    # --- HOT SEARCH ---
    def get_hot_payload(self, force: bool = False) -> dict[str, Any]:
        now = time.time()
        need_fetch = force or not any(self._hot.values()) or (now - self._hot_ts) >= HOT_TTL_SEC
        if need_fetch:
            results: dict[str, list[dict[str, Any]]] = {}
            with ThreadPoolExecutor(max_workers=3) as pool:
                futs = {
                    "baidu": pool.submit(fetch_baidu_hot, 30),
                    "douyin": pool.submit(fetch_douyin_hot, 30),
                    "weibo": pool.submit(fetch_weibo_hot, 30),
                }
                for key, fut in futs.items():
                    try:
                        res = fut.result(timeout=10)
                        if res:
                            results[key] = res
                    except Exception as exc:
                        log.warning("Hot fetch [%s] failed: %s", key, exc)

            if results:
                with self._lock:
                    for k, v in results.items():
                        self._hot[k] = v
                    self._hot_ts = time.time()

        with self._lock:
            platforms = {k: list(v) for k, v in self._hot.items()}
            ts = self._hot_ts or time.time()

        return {
            "updatedAt": datetime.fromtimestamp(ts, tz=CN_TZ).strftime("%Y-%m-%d %H:%M:%S"),
            "updatedTs": int(ts),
            "platforms": platforms,
            "sources": ["百度热搜", "抖音热榜", "微博热搜"],
        }

    # --- MANUAL REFRESH ---
    def manual_refresh(self, scope: str = "all") -> tuple[bool, str]:
        now = time.time()
        with self._lock:
            elapsed = now - self._last_manual_refresh
            if elapsed < MANUAL_REFRESH_COOLDOWN:
                wait = int(MANUAL_REFRESH_COOLDOWN - elapsed)
                return False, f"数据已是最新，请 {wait} 秒后再手动刷新"
            self._last_manual_refresh = now

        if scope in ("oil", "all"):
            self.refresh_oil(force=True)
        if scope in ("gold", "all"):
            self.get_gold_payload(force=True)
        if scope in ("stocks", "all"):
            self.get_stocks_payload(force=True)
        if scope in ("hot", "all"):
            self.get_hot_payload(force=True)
        if scope in ("lottery", "all"):
            lottery_store.get_payload(force=True)
        return True, "实时数据已同步至最新"


store = MarketHubStore()


def background_refresher() -> None:
    while True:
        time.sleep(CACHE_TTL_SEC)
        try:
            store.refresh_oil(force=True)
        except Exception as exc:
            log.warning("Background oil refresh error: %s", exc)


def fund_close_lock_watcher() -> None:
    """Right after 15:00 on trading days, automatically freeze all tracked funds at 15:00 close."""
    while True:
        time.sleep(20)
        try:
            gold_pct = (store._gold_quotes.get("AU9999") or {}).get("pct")
            locked_cnt = fund_news_store.snapshot_close_locks_if_due(gold_pct=gold_pct)
            if locked_cnt > 0:
                log.info("15:00 auto-locked closing estimates for %d funds", locked_cnt)
        except Exception as exc:
            log.warning("Fund 15:00 auto-lock watcher error: %s", exc)


class HubRequestHandler(BaseHTTPRequestHandler):
    server_version = "ChinaMarketPulse/2.0"

    def log_message(self, fmt: str, *args: Any) -> None:
        log.info("%s - %s", self.address_string(), fmt % args)

    def _send_json(self, status: int, data: Any, extra_headers: dict[str, str] | None = None) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Vary", "Origin, Cookie")
        self.send_header("X-Content-Type-Options", "nosniff")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:
        # Cross-origin preflight is intentionally denied so copied external sites cannot call our APIs
        self._send_json(403, {"ok": False, "error": "访问受限：禁止跨域调用本站接口"})

    def _is_local_ops_probe(self) -> bool:
        x_real = (self.headers.get("X-Real-IP") or "").strip()
        xff = (self.headers.get("X-Forwarded-For") or "").strip()
        peer = self.client_address[0] if self.client_address else ""
        return peer in ("127.0.0.1", "::1") and not x_real and not xff

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/")
        qs = urllib.parse.parse_qs(parsed.query)

        if path == "/api/health" and self._is_local_ops_probe():
            self._send_json(200, {
                "ok": True,
                "provincesLoaded": len(store._provinces),
                "stocksLoaded": len(store._stocks),
                "goldLoaded": bool(store._gold_quotes),
                "hotLoaded": {k: len(v) for k, v in store._hot.items()},
                "updatedTs": int(store._oil_updated_at),
            })
            return

        if path == "/api/session":
            code, payload, set_cookie = api_guard.issue_session(self.headers, self._client_ip())
            extra = {"Set-Cookie": set_cookie} if set_cookie else None
            self._send_json(code, payload, extra_headers=extra)
            return

        # Enforce same-origin + signed session + HMAC signature on all API endpoints
        ok, err_code, err_payload = api_guard.verify_request("GET", path, self.headers, self._client_ip())
        if not ok:
            self._send_json(err_code, err_payload)
            return

        if path == "/api/health":
            self._send_json(200, {
                "ok": True,
                "provincesLoaded": len(store._provinces),
                "stocksLoaded": len(store._stocks),
                "goldLoaded": bool(store._gold_quotes),
                "hotLoaded": {k: len(v) for k, v in store._hot.items()},
                "updatedTs": int(store._oil_updated_at),
            })
            return

        if path == "/api/cities":
            groups = [{"province": p, "cities": cs} for p, cs in PROVINCE_CITIES.items()]
            self._send_json(200, {
                "defaultCity": "济南",
                "hotCities": HOT_CITIES,
                "groups": groups,
            })
            return

        if path == "/api/prices":
            city = qs.get("city", ["济南"])[0]
            try:
                self._send_json(200, store.get_city_payload(city))
            except Exception as exc:
                log.exception("Error serving /api/prices")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/gold":
            try:
                self._send_json(200, store.get_gold_payload(force=False))
            except Exception as exc:
                log.exception("Error serving /api/gold")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/stocks":
            try:
                self._send_json(200, store.get_stocks_payload(force=False))
            except Exception as exc:
                log.exception("Error serving /api/stocks")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/stocks/detail":
            code = qs.get("code", [""])[0]
            force = qs.get("force", ["0"])[0] == "1"
            try:
                self._send_json(200, store.get_stock_detail(code, force=force))
            except ValueError as exc:
                self._send_json(400, {"error": str(exc)})
            except Exception as exc:
                log.exception("Error serving /api/stocks/detail")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/stocks/news":
            force = qs.get("force", ["0"])[0] == "1"
            try:
                self._send_json(200, fund_news_store.get_stock_news(force=force))
            except Exception as exc:
                log.exception("Error serving /api/stocks/news")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/funds/search":
            q = qs.get("q", [""])[0]
            try:
                self._send_json(200, {"query": q, "items": fund_news_store.search_funds(q)})
            except Exception as exc:
                log.exception("Error serving /api/funds/search")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/funds/batch":
            raw_codes = qs.get("codes", [""])[0]
            codes = [c.strip() for c in raw_codes.split(",") if c.strip()]
            gold_pct = (store._gold_quotes.get("AU9999") or {}).get("pct")
            try:
                self._send_json(200, fund_news_store.get_funds_batch(codes, gold_pct=gold_pct))
            except Exception as exc:
                log.exception("Error serving /api/funds/batch")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/funds/detail":
            code = qs.get("code", [""])[0]
            force = qs.get("force", ["0"])[0] == "1"
            gold_pct = (store._gold_quotes.get("AU9999") or {}).get("pct")
            try:
                self._send_json(200, fund_news_store.get_fund_detail(code, gold_pct=gold_pct, force=force))
            except ValueError as exc:
                self._send_json(400, {"error": str(exc)})
            except Exception as exc:
                log.exception("Error serving /api/funds/detail")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/hot":
            try:
                self._send_json(200, store.get_hot_payload(force=False))
            except Exception as exc:
                log.exception("Error serving /api/hot")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/weather":
            city = qs.get("city", ["济南"])[0]
            force = qs.get("force", ["0"])[0] == "1"
            try:
                resolved_city, _ = store.resolve_city(city)
                self._send_json(200, life_store.get_weather(resolved_city, force=force))
            except Exception as exc:
                log.exception("Error serving /api/weather")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/quote":
            rand = qs.get("random", ["0"])[0] == "1"
            try:
                self._send_json(200, life_store.get_quote(random_mode=rand))
            except Exception as exc:
                log.exception("Error serving /api/quote")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/movies":
            try:
                self._send_json(200, life_store.get_movies(history_days=14))
            except Exception as exc:
                log.exception("Error serving /api/movies")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/lottery":
            force = qs.get("force", ["0"])[0] == "1"
            try:
                self._send_json(200, lottery_store.get_payload(force=force))
            except Exception as exc:
                log.exception("Error serving /api/lottery")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/lottery/history":
            game = qs.get("game", ["ssq"])[0]
            page = int(qs.get("page", ["1"])[0] or 1)
            size = int(qs.get("size", ["20"])[0] or 20)
            issue = qs.get("issue", [""])[0]
            date_q = qs.get("date", [""])[0]
            try:
                self._send_json(200, lottery_store.query_history(game=game, page=page, size=size, issue=issue, date_q=date_q))
            except Exception as exc:
                log.exception("Error serving /api/lottery/history")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/wallpapers":
            cid = qs.get("cid", ["36"])[0]
            page = int(qs.get("page", ["1"])[0] or 1)
            count = int(qs.get("count", ["24"])[0] or 24)
            q = qs.get("q", [""])[0]
            try:
                self._send_json(200, wallpaper_store.list_wallpapers(cid=cid, page=page, count=count, q=q))
            except Exception as exc:
                log.exception("Error serving /api/wallpapers")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/wallpapers/random":
            cid = qs.get("cid", ["all"])[0]
            try:
                self._send_json(200, wallpaper_store.random_wallpaper(cid=cid))
            except Exception as exc:
                log.exception("Error serving /api/wallpapers/random")
                self._send_json(500, {"error": str(exc)})
            return

        if path == "/api/wallpapers/download":
            raw_url = (qs.get("url", [""])[0] or "").strip()
            raw_name = (qs.get("name", ["wallpaper"])[0] or "wallpaper").strip()
            try:
                parsed = urllib.parse.urlparse(raw_url)
                if parsed.scheme not in ("http", "https") or not parsed.hostname:
                    self._send_json(400, {"error": "invalid url"})
                    return
                import ipaddress, socket
                infos = socket.getaddrinfo(parsed.hostname, None)
                for info in infos:
                    ip_obj = ipaddress.ip_address(info[4][0])
                    if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_multicast or ip_obj.is_reserved:
                        self._send_json(403, {"error": "blocked host"})
                        return
                req = urllib.request.Request(raw_url, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36"})
                with urllib.request.urlopen(req, timeout=15) as resp:
                    ctype = (resp.headers.get("Content-Type") or "image/jpeg").split(";")[0].strip()
                    if not ctype.startswith("image/"):
                        ctype = "image/jpeg"
                    data = resp.read(25 * 1024 * 1024)
                ext = ".png" if "png" in ctype else (".webp" if "webp" in ctype else ".jpg")
                safe_base = re.sub(r'[\\/:*?"<>|\r\n]+', "_", raw_name)[:48].strip(" ._") or "wallpaper"
                if not re.search(r"\.(jpg|jpeg|png|webp)$", safe_base, re.I):
                    safe_base += ext
                utf8_name = urllib.parse.quote(safe_base)
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Content-Disposition", f"attachment; filename=\"wallpaper{ext}\"; filename*=UTF-8''{utf8_name}")
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(data)
            except Exception as exc:
                self._send_json(502, {"error": f"download failed: {exc}"})
            return

        self._send_json(404, {"error": "Not found"})

    def _client_ip(self) -> str:
        x_real = (self.headers.get("X-Real-IP") or "").strip()
        if x_real:
            return x_real
        xff = (self.headers.get("X-Forwarded-For") or "").strip()
        if xff:
            return xff.split(",")[0].strip()
        return self.client_address[0] if self.client_address else "unknown"

    def _read_json_body(self, max_bytes: int = 600 * 1024) -> dict[str, Any]:
        raw_len = self.headers.get("Content-Length") or "0"
        try:
            length = int(raw_len)
        except ValueError as exc:
            raise ValueError("无效的请求长度") from exc
        if length < 0 or length > max_bytes:
            raise ValueError(f"请求体过大（上限 {max_bytes // 1024} KB）")
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        try:
            obj = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            raise ValueError("JSON 格式无效") from exc
        if not isinstance(obj, dict):
            raise ValueError("请求体必须为 JSON 对象")
        return obj

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path.rstrip("/")
        qs = urllib.parse.parse_qs(parsed.query)

        # Enforce same-origin + signed session + HMAC signature on all POST endpoints
        ok, err_code, err_payload = api_guard.verify_request("POST", path, self.headers, self._client_ip())
        if not ok:
            self._send_json(err_code, err_payload)
            return

        if path == "/api/lottery/scan":
            # Bodyless Nginx auth_request only. Ticket bytes go directly to the OCR worker.
            self._send_json(200, {"ok": True})
            return

        if path == "/api/refresh":
            scope = qs.get("scope", ["all"])[0]
            ok, msg = store.manual_refresh(scope=scope)
            self._send_json(200 if ok else 429, {"ok": ok, "message": msg})
            return

        if path in ("/api/sync/pull", "/api/sync/push", "/api/sync/history"):
            try:
                body = self._read_json_body()
            except ValueError as exc:
                self._send_json(400, {"ok": False, "error": str(exc)})
                return
            client_ip = self._client_ip()
            try:
                if path == "/api/sync/pull":
                    code, resp = cloud_sync_store.pull(body.get("passphrase"), client_ip=client_ip)
                elif path == "/api/sync/push":
                    code, resp = cloud_sync_store.push(
                        body.get("passphrase"),
                        body.get("data"),
                        base_version=body.get("baseVersion"),
                        force=bool(body.get("force", False)),
                        client_ip=client_ip,
                    )
                else:
                    code, resp = cloud_sync_store.history(body.get("passphrase"), client_ip=client_ip)
                self._send_json(code, resp)
            except Exception as exc:
                log.exception("Error serving %s", path)
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"error": "Not found"})


def main() -> None:
    log.info("Starting China Market Pulse API on %s:%d", HOST, PORT)
    # Warm up oil immediately, other modules in background thread so startup is instant
    store.refresh_oil(force=True)

    def warmup_extras() -> None:
        try:
            store.get_gold_payload(force=True)
            time.sleep(1.0)
            store.get_stocks_payload(force=True)
            store.get_hot_payload(force=True)
            lottery_store.get_payload(force=True)
            log.info("Warmup complete for gold/stocks/hot/lottery (stocks=%d)", len(store._stocks))
        except Exception as exc:
            log.warning("Warmup error: %s", exc)

    threading.Thread(target=warmup_extras, daemon=True).start()
    threading.Thread(target=background_refresher, daemon=True).start()
    threading.Thread(target=fund_close_lock_watcher, daemon=True).start()

    httpd = ThreadingHTTPServer((HOST, PORT), HubRequestHandler)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
