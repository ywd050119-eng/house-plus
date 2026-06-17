from flask import Blueprint, redirect, render_template, request, url_for
from models import House
import math

list_page = Blueprint('list_page', __name__)
PER_PAGE = 10


def _to_float(value):
    # 筛选和排序需要比较价格/面积；数据库字段是字符串时先转成 float。
    try:
        return float(str(value).replace(',', '').strip())
    except (TypeError, ValueError):
        return None


def _search_condition(field, keyword):
    if field == 'addr':
        return (
            House.title.contains(keyword)
            | House.region.contains(keyword)
            | House.block.contains(keyword)
            | House.address.contains(keyword)
            | House.traffic.contains(keyword)
            | House.highlights.contains(keyword)
            | House.matching.contains(keyword)
            | House.travel.contains(keyword)
        )

    return House.rooms.contains(keyword)


def _keyword_score(house, keyword):
    # “全文检索”采用轻量级多字段加权命中：不依赖数据库全文索引，
    # 适合当前项目已有 MySQL 表结构，能显著提升搜索命中范围和排序准确度。
    fields = [
        (house.title, 6),
        (house.address, 5),
        (house.block, 4),
        (house.region, 3),
        (house.rooms, 3),
        (house.traffic, 2),
        (house.highlights, 2),
        (house.matching, 1),
        (house.travel, 1),
    ]
    score = 0
    for value, weight in fields:
        text = str(value or '')
        if keyword and keyword in text:
            score += weight
            if text == keyword:
                score += weight
            if text.startswith(keyword):
                score += max(1, weight // 2)
    return score


def _search_houses(field, keyword):
    # 搜索结果先由数据库粗筛，再按字段权重进行相关度排序；
    # 相关度相同时，优先展示浏览热度和发布时间更高的房源。
    result = House.query.filter(_search_condition(field, keyword)).all()
    result.sort(
        key=lambda house: (
            _keyword_score(house, keyword),
            house.page_views or 0,
            house.publish_time or 0,
        ),
        reverse=True,
    )
    return result


def _filter_params():
    # 将 URL 查询参数集中收口，后续筛选、排序、模板回填都使用同一份参数。
    return {
        'min_price': request.args.get('min_price', '').strip(),
        'max_price': request.args.get('max_price', '').strip(),
        'min_area': request.args.get('min_area', '').strip(),
        'max_area': request.args.get('max_area', '').strip(),
        'rooms_filter': request.args.get('rooms_filter', '').strip(),
        'rent_type': request.args.get('rent_type', '').strip(),
        'sort': request.args.get('sort', '').strip(),
    }


def _in_range(value, min_value, max_value):
    # 范围筛选的通用判断：非法输入会被视为未填写，避免页面因用户输入报错。
    number = _to_float(value)
    min_number = _to_float(min_value) if min_value else None
    max_number = _to_float(max_value) if max_value else None
    if number is None:
        return False
    if min_number is not None and number < min_number:
        return False
    if max_number is not None and number > max_number:
        return False
    return True


def _apply_filters(houses, default_sort='new'):
    # 由于 price/area 在模型中是字符串字段，复杂筛选放在 Python 层完成；
    # 返回筛选后的房源列表和参数，供列表页、搜索页共用。
    params = _filter_params()
    result = list(houses)

    if params['min_price'] or params['max_price']:
        result = [
            house for house in result
            if _in_range(house.price, params['min_price'], params['max_price'])
        ]

    if params['min_area'] or params['max_area']:
        result = [
            house for house in result
            if _in_range(house.area, params['min_area'], params['max_area'])
        ]

    if params['rooms_filter']:
        result = [
            house for house in result
            if house.rooms and params['rooms_filter'] in house.rooms
        ]

    if params['rent_type']:
        result = [
            house for house in result
            if house.rent_type and params['rent_type'] in house.rent_type
        ]

    sort_key = params['sort'] or default_sort
    # 排序逻辑统一放在这里，页面只需要传 sort 参数即可。
    if sort_key == 'price_asc':
        result.sort(key=lambda house: _to_float(house.price) or 0)
    elif sort_key == 'price_desc':
        result.sort(key=lambda house: _to_float(house.price) or 0, reverse=True)
    elif sort_key == 'area_desc':
        result.sort(key=lambda house: _to_float(house.area) or 0, reverse=True)
    elif sort_key == 'area_asc':
        result.sort(key=lambda house: _to_float(house.area) or 0)
    elif sort_key == 'publish_asc':
        result.sort(key=lambda house: house.publish_time or 0)
    elif sort_key == 'publish_desc':
        result.sort(key=lambda house: house.publish_time or 0, reverse=True)
    elif sort_key == 'views_desc':
        result.sort(key=lambda house: house.page_views or 0, reverse=True)
    else:
        result.sort(key=lambda house: house.publish_time or 0, reverse=True)

    return result, params


def _list_stats(houses):
    # 筛选结果摘要，用于筛选条左侧显示“匹配房源、平均租金、覆盖商圈”。
    prices = [_to_float(house.price) for house in houses]
    prices = [price for price in prices if price is not None]
    blocks = {house.block for house in houses if house.block}
    return {
        'total': len(houses),
        'avg_price': round(sum(prices) / len(prices)) if prices else 0,
        'min_price': round(min(prices)) if prices else 0,
        'max_price': round(max(prices)) if prices else 0,
        'block_count': len(blocks),
    }


def _paginate(items, page):
    # 对 Python 层筛选后的结果手动分页，保证分页数量与筛选结果一致。
    total_num = max(math.ceil(len(items) / PER_PAGE), 1)
    page = min(max(page, 1), total_num)
    start = (page - 1) * PER_PAGE
    return items[start:start + PER_PAGE], page, total_num


@list_page.route('/query')
def search_txt_info():
    if request.args.get('addr'):
        keyword = request.args.get('addr', '').strip()
        result = _search_houses('addr', keyword)
        result, params = _apply_filters(result)
        return render_template(
            'search_list.html',
            house_list=result,
            filter_params=params,
            filter_action='/query',
            source_addr=keyword,
            source_rooms='',
            list_stats=_list_stats(result),
        )

    if request.args.get('rooms'):
        keyword = request.args.get('rooms', '').strip()
        result = _search_houses('rooms', keyword)
        result, params = _apply_filters(result)
        return render_template(
            'search_list.html',
            house_list=result,
            filter_params=params,
            filter_action='/query',
            source_addr='',
            source_rooms=keyword,
            list_stats=_list_stats(result),
        )

    return redirect(url_for('index_page.index'))


@list_page.route('/list/pattern/<int:page>')
def return_new_list(page):
    result = House.query.all()
    result, params = _apply_filters(result, default_sort='new')
    page_items, page_num, total_num = _paginate(result, page)
    return render_template(
        'list.html',
        house_list=page_items,
        page_num=page_num,
        total_num=total_num,
        filter_params=params,
        filter_action=url_for('list_page.return_new_list', page=1),
        list_stats=_list_stats(result),
    )


@list_page.route('/list/hot_house/<int:page>')
def return_hot_list(page):
    result = House.query.all()
    result, params = _apply_filters(result, default_sort='views_desc')
    page_items, page_num, total_num = _paginate(result, page)
    return render_template(
        'list.html',
        house_list=page_items,
        page_num=page_num,
        total_num=total_num,
        filter_params=params,
        filter_action=url_for('list_page.return_hot_list', page=1),
        list_stats=_list_stats(result),
    )


def deal_title_over(word):
    if len(word) > 15:
        return word[:15] + '...'
    return word


def deal_direction(word):
    if len(word) == 0 or word is None:
        return '暂无信息'
    return word


list_page.add_app_template_filter(deal_title_over, 'dealover')
list_page.add_app_template_filter(deal_direction, 'dealdirection')
