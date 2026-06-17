from flask import Blueprint, jsonify, render_template, request
from models import House
import hashlib
import math

map_page = Blueprint('map_page', __name__)

BEIJING_CENTER = (39.9042, 116.4074)


def _to_float(value):
    # 地图筛选、排序和统计会用到价格数值；这里统一处理字符串转数字。
    try:
        return float(str(value).replace(',', '').strip())
    except (TypeError, ValueError):
        return 0


def _stable_coordinate(text):
    # 当前 house_info 表没有真实经纬度字段。
    # 为了让地图功能可用，这里根据房源文本生成稳定模拟坐标：
    # 同一房源每次得到的位置一致，后续接入真实 lat/lng 后可替换此函数。
    digest = hashlib.md5((text or 'house').encode('utf-8')).hexdigest()
    lat_seed = int(digest[:8], 16) / 0xffffffff
    lng_seed = int(digest[8:16], 16) / 0xffffffff
    lat = BEIJING_CENTER[0] + (lat_seed - 0.5) * 0.42
    lng = BEIJING_CENTER[1] + (lng_seed - 0.5) * 0.56
    return round(lat, 6), round(lng, 6)


def _query_houses():
    # 地图接口支持两类加载方式：
    # 1. 普通地图筛选：按关键词、租金、户型、排序返回房源。
    # 2. AI 地图对比：传 compare_ids 时只返回指定房源，便于地图空间对比。
    compare_ids = request.args.get('compare_ids', '').strip()
    keyword = request.args.get('keyword', '').strip()
    min_price = _to_float(request.args.get('min_price', ''))
    max_price = _to_float(request.args.get('max_price', ''))
    rooms = request.args.get('rooms', '').strip()
    sort = request.args.get('sort', 'views').strip()

    query = House.query
    if compare_ids:
        ids = [int(item) for item in compare_ids.split(',') if item.strip().isdigit()]
        if ids:
            query = query.filter(House.id.in_(ids))
    if keyword:
        query = query.filter(
            House.region.contains(keyword)
            | House.block.contains(keyword)
            | House.address.contains(keyword)
            | House.title.contains(keyword)
        )
    houses = query.limit(400).all()

    if min_price:
        houses = [house for house in houses if _to_float(house.price) >= min_price]
    if max_price:
        houses = [house for house in houses if _to_float(house.price) <= max_price]
    if rooms:
        houses = [house for house in houses if house.rooms and rooms in house.rooms]

    if sort == 'price_asc':
        houses.sort(key=lambda house: _to_float(house.price))
    elif sort == 'price_desc':
        houses.sort(key=lambda house: _to_float(house.price), reverse=True)
    else:
        houses.sort(key=lambda house: house.page_views or 0, reverse=True)

    return houses[:220]


def _summary(houses):
    # 地图侧栏统计区使用的摘要数据：数量、平均租金、商圈数量和热门户型。
    prices = [_to_float(house.price) for house in houses if _to_float(house.price)]
    blocks = {house.block for house in houses if house.block}
    room_counts = {}
    for house in houses:
        if house.rooms:
            room_counts[house.rooms] = room_counts.get(house.rooms, 0) + 1
    hot_rooms = sorted(room_counts.items(), key=lambda item: item[1], reverse=True)[:5]
    return {
        'total': len(houses),
        'avg_price': math.floor(sum(prices) / len(prices)) if prices else 0,
        'block_count': len(blocks),
        'hot_rooms': hot_rooms,
    }


@map_page.route('/map')
def map_view():
    # 地图找房独立页面，前端通过 /api/map/houses 异步加载房源点位。
    return render_template('map.html')


@map_page.route('/api/map/houses')
def map_houses():
    houses = _query_houses()
    # 热点规则：当前结果集中浏览热度前 25% 的房源标记为热点。
    # 前端根据 is_hot 将热点渲染为红点，普通房源渲染为蓝点。
    hot_threshold = 0
    if houses:
        views = sorted([(house.page_views or 0) for house in houses], reverse=True)
        threshold_index = max(min(len(views) // 4, len(views) - 1), 0)
        hot_threshold = views[threshold_index]
    data = []
    for house in houses:
        lat, lng = _stable_coordinate(f'{house.region}-{house.block}-{house.address}-{house.id}')
        page_views = house.page_views or 0
        data.append({
            'id': house.id,
            'title': house.title,
            'address': house.address,
            'region': house.region,
            'block': house.block,
            'rooms': house.rooms,
            'area': house.area,
            'price': house.price,
            'rent_type': house.rent_type,
            'traffic': house.traffic,
            'page_views': page_views,
            'is_hot': bool(page_views and page_views >= hot_threshold),
            'lat': lat,
            'lng': lng,
            'url': f'/house/{house.id}',
        })
    return jsonify({'houses': data, 'summary': _summary(houses)})
