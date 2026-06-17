from flask import Blueprint, jsonify, render_template, request
from models import House
from sqlalchemy import func

index_page = Blueprint('index_page', __name__)


def _to_float(value):
    # 数据库存储的价格、面积可能是字符串；统计前统一做安全数值转换。
    try:
        return float(str(value).replace(',', '').strip())
    except (TypeError, ValueError):
        return None


def _market_summary():
    # 首页市场概览数据来源于全量房源，用于展示平均租金、平均面积、
    # 覆盖商圈、热门商圈和热门户型，帮助用户进入首页就获得市场感知。
    houses = House.query.with_entities(
        House.price,
        House.area,
        House.region,
        House.block,
        House.rooms,
    ).all()
    prices = [_to_float(house.price) for house in houses]
    prices = [price for price in prices if price is not None]
    areas = [_to_float(house.area) for house in houses]
    areas = [area for area in areas if area is not None]
    blocks = {}
    rooms = {}

    for house in houses:
        if house.block:
            blocks[house.block] = blocks.get(house.block, 0) + 1
        if house.rooms:
            rooms[house.rooms] = rooms.get(house.rooms, 0) + 1

    top_blocks = sorted(blocks.items(), key=lambda item: item[1], reverse=True)[:6]
    hot_rooms = sorted(rooms.items(), key=lambda item: item[1], reverse=True)[:4]

    # 返回模板可直接消费的结构化统计数据，避免模板中出现复杂计算逻辑。
    return {
        'avg_price': round(sum(prices) / len(prices)) if prices else 0,
        'avg_area': round(sum(areas) / len(areas), 1) if areas else 0,
        'block_count': len(blocks),
        'room_count': len(rooms),
        'top_blocks': top_blocks,
        'hot_rooms': hot_rooms,
    }


def _search_condition(field, keyword):
    # 首页智能搜索复用该条件：地区搜索会匹配行政区、商圈和小区地址；
    # 户型搜索则精确匹配 rooms 字段。
    if field == 'addr':
        return (
            House.region.contains(keyword)
            | House.block.contains(keyword)
            | House.address.contains(keyword)
        )

    return House.rooms == keyword


@index_page.route('/')
def index():
    house_total_num = House.query.count()
    house_new_list = House.query.order_by(House.publish_time.desc()).limit(6).all()
    house_hot_list = House.query.order_by(House.page_views.desc()).limit(4).all()
    market = _market_summary()
    return render_template(
        'index.html',
        num=house_total_num,
        house_new_list=house_new_list,
        house_hot_list=house_hot_list,
        market=market,
    )


@index_page.route('/search/keyword/', methods=['POST'])
def search_kw():
    keyword = request.form.get('kw', '').strip()
    info = request.form.get('info', '')

    if not keyword:
        return jsonify({'code': 0, 'info': []})

    is_addr_search = info in ('地区搜索', '鍦板尯鎼滅储')
    is_rooms_search = info in ('户型搜索', '房型搜索', '鎴峰瀷鎼滅储')

    if is_addr_search:
        house_data = House.query.with_entities(House.address, func.count()).filter(
            _search_condition('addr', keyword)
        )
        result = house_data.group_by(House.address).order_by(func.count().desc()).limit(9).all()
    elif is_rooms_search:
        house_data = House.query.with_entities(House.rooms, func.count()).filter(
            _search_condition('rooms', keyword)
        )
        result = house_data.group_by(House.rooms).order_by(func.count().desc()).limit(9).all()
    else:
        return jsonify({'code': 0, 'info': []})

    data = [{'t_name': name, 'num': num} for name, num in result]
    return jsonify({'code': 1 if data else 0, 'info': data})
