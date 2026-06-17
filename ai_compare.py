from flask import Blueprint, jsonify, request
import json
import os
from pathlib import Path
import urllib.error
import urllib.request

ai_compare = Blueprint('ai_compare', __name__)
BASE_DIR = Path(__file__).resolve().parent
LOCAL_SETTINGS_PATH = BASE_DIR / 'settings.local.json'


def _load_deepseek_api_key():
    # DeepSeek Key 的读取优先级：
    # 1. 系统环境变量 DEEPSEEK_API_KEY，适合部署环境。
    # 2. 项目根目录 settings.local.json，适合本地开发和演示。
    # 这样用户无需每次打开 PowerShell 设置环境变量。
    env_key = os.environ.get('DEEPSEEK_API_KEY', '').strip()
    if env_key:
        return env_key

    if not LOCAL_SETTINGS_PATH.exists():
        return ''

    try:
        config = json.loads(LOCAL_SETTINGS_PATH.read_text(encoding='utf-8'))
    except (OSError, json.JSONDecodeError):
        return ''

    return (
        config.get('DEEPSEEK_API_KEY')
        or config.get('deepseek_api_key')
        or config.get('api_key')
        or ''
    ).strip()


def _house_line(house):
    # 将前端传来的房源对象压缩成一行文本，作为 AI Prompt 的基础数据。
    return (
        f"- ID {house.get('id')}: {house.get('address') or house.get('title') or '房源'}；"
        f"租金 {house.get('price') or '-'} 元/月；"
        f"面积 {house.get('area') or '-'} 平方米；"
        f"户型 {house.get('rooms') or '-'}；"
        f"区域 {house.get('region') or '-'} / {house.get('block') or '-'}；"
        f"租住方式 {house.get('rent_type') or '-'}；"
        f"交通 {house.get('traffic') or '暂无'}"
    )


def _fallback_compare(houses, commute_target):
    # 未配置 DeepSeek Key 时的本地兜底逻辑。
    # 该逻辑不调用外部 API，保证页面功能不会因为缺少 Key 而直接报错。
    prices = []
    for house in houses:
        try:
            prices.append((float(str(house.get('price') or 0).replace(',', '')), house))
        except ValueError:
            continue
    cheapest = min(prices, key=lambda item: item[0])[1] if prices else None
    lines = [
        '暂未检测到 DEEPSEEK_API_KEY，先给出本地版对比结论：',
        '',
        f'本次选择了 {len(houses)} 套房源。'
    ]
    if cheapest:
        lines.append(f"价格优先：{cheapest.get('address') or cheapest.get('title')} 的月租最低，适合作为预算基准。")
    if commute_target:
        lines.append(f'通勤目的地：{commute_target}。当前数据缺少真实经纬度/路线 API，建议以地图通勤圈结果作为距离参考。')
    lines.extend([
        '选择建议：',
        '1. 先按月租和面积筛掉明显不合适的房源。',
        '2. 再看交通字段与商圈位置，优先保留交通描述更清晰的房源。',
        '3. 最后结合详情页设施、收藏和浏览热度做取舍。',
        '',
        '配置 DeepSeek key 后，这里会输出更完整的 AI 对比，包括通勤、附近福利、价格/面积性价比和风险提醒。'
    ])
    return '\n'.join(lines)


def _fallback_summary(house, commute_target, question):
    # 单房源总结模式的本地兜底逻辑，用于详情页 AI 总结。
    lines = [
        '暂未检测到 DEEPSEEK_API_KEY，先给出本地版房源总结：',
        '',
        f"房源：{house.get('address') or house.get('title') or '当前房源'}",
        f"租金：{house.get('price') or '-'} 元/月",
        f"面积/户型：{house.get('area') or '-'} 平方米，{house.get('rooms') or '-'}",
        f"区域：{house.get('region') or '-'} / {house.get('block') or '-'}",
        '',
        '优点：',
        '1. 房源基础信息完整，适合先按价格、面积和户型做初筛。',
        '2. 如果交通字段描述清晰，可以作为通勤便利性的初步参考。',
        '',
        '可能不足：',
        '1. 当前数据缺少真实经纬度、路线和周边 POI，周边福利只能做保守判断。',
        '2. 仍建议结合详情页设施、看房照片和实际通勤路线再决策。',
    ]
    if commute_target:
        lines.append(f'\n通勤关注：你填写的通勤地点是「{commute_target}」，建议在地图页设置通勤圈进一步核对距离。')
    if question:
        lines.append(f'\n额外关注：{question}')
    return '\n'.join(lines)


@ai_compare.route('/api/ai/compare', methods=['POST'])
def compare_houses():
    # 统一 AI 接口：
    # mode=compare  时要求至少两套房源，用于多房源横向对比。
    # mode=summary  时只需要一套房源，用于详情页总结当前房源。
    payload = request.get_json(silent=True) or {}
    houses = payload.get('houses') or []
    commute_target = (payload.get('commute_target') or '').strip()
    question = (payload.get('question') or '').strip()
    mode = (payload.get('mode') or 'compare').strip()

    if mode == 'summary':
        if not houses:
            return jsonify({'ok': False, 'message': '缺少当前房源信息，无法总结。'}), 400
    elif len(houses) < 2:
        return jsonify({'ok': False, 'message': '请至少选择 2 套房源再进行 AI 对比。'}), 400

    api_key = _load_deepseek_api_key()
    if not api_key:
        if mode == 'summary':
            return jsonify({
                'ok': True,
                'message': _fallback_summary(houses[0], commute_target, question),
                'mode': 'fallback',
            })
        return jsonify({'ok': True, 'message': _fallback_compare(houses, commute_target), 'mode': 'fallback'})

    if mode == 'summary':
        # 详情页单房源总结：重点分析优缺点、通勤便利、适合人群和看房风险。
        prompt = '\n'.join([
            '你是一个专业租房顾问。请用中文总结单套房源，要求具体、客观、可执行。',
            '必须覆盖：房源核心信息、优点、缺点或风险、通勤便利性、附近福利与生活便利推断、适合人群、看房前需要确认的问题。',
            '如果缺少真实经纬度、路线或周边 POI 数据，请明确说明这是基于现有字段的推断，不要编造具体地铁站、学校、商场名称。',
            f'用户通勤目的地：{commute_target or "未填写"}',
            f'用户额外关注：{question or "无"}',
            '房源数据：',
            _house_line(houses[0]),
        ])
    else:
        # 多房源对比：重点比较价格、面积、通勤、周边便利和最终推荐排序。
        prompt = '\n'.join([
            '你是一个专业租房顾问。请用中文对用户选择的房源做清晰、可执行的对比。',
            '必须覆盖：价格对比、面积/户型性价比、通勤距离或通勤便利性、附近福利与生活便利、交通风险、最终推荐排序。',
            '如果缺少真实经纬度或周边 POI 数据，请明确说明这是基于现有字段的推断，不要编造具体地铁站或商场。',
            f'用户通勤目的地：{commute_target or "未填写"}',
            f'用户额外关注：{question or "无"}',
            '房源数据：',
            '\n'.join(_house_line(house) for house in houses),
        ])
    body = {
        'model': 'deepseek-chat',
        'messages': [
            {'role': 'system', 'content': '你擅长房源对比和租房决策，请给出结构化、客观、可执行的建议。'},
            {'role': 'user', 'content': prompt},
        ],
        'temperature': 0.4,
    }
    req = urllib.request.Request(
        # DeepSeek Chat Completions API 调用。
        # 注意：API Key 只出现在服务端请求头中，不会暴露到前端页面。
        'https://api.deepseek.com/chat/completions',
        data=json.dumps(body).encode('utf-8'),
        headers={
            'Content-Type': 'application/json',
            'Authorization': f'Bearer {api_key}',
        },
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode('utf-8'))
    except urllib.error.HTTPError as exc:
        error_detail = exc.read().decode('utf-8', errors='ignore')
        if exc.code == 401:
            return jsonify({
                'ok': False,
                'message': 'DeepSeek 鉴权失败：请确认 settings.local.json 或环境变量 DEEPSEEK_API_KEY 中填写的是 DeepSeek 平台有效 API Key。',
                'detail': error_detail,
            }), 502
        return jsonify({'ok': False, 'message': f'AI 服务调用失败：HTTP {exc.code}', 'detail': error_detail}), 502
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        return jsonify({'ok': False, 'message': f'AI 服务调用失败：{exc}'}), 502

    message = data.get('choices', [{}])[0].get('message', {}).get('content', '').strip()
    return jsonify({'ok': True, 'message': message or 'AI 未返回有效内容，请稍后重试。', 'mode': 'deepseek'})
