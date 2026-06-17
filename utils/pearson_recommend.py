from utils.con_to_db import query_data
from math import sqrt

# 获取推荐表中所有的用户id
"""
1. 创建一个函数
2. 获取推荐表中的所有用户浏览的信息， 根据用户ID进行分类 ，获取所有的用户的ID
3. 对获取到的结果进行变形
"""


def get_total_u_id():
    # 用来获取推荐表中 所有的用户ID
    sql = 'select user_id from house_recommend group by user_id'
    result = query_data(sql)
    # 将所有的用户ID放入到一个列表中
    total_u_id = list([i[0] for i in result])
    return total_u_id


# 获取每个用户的浏览记录
"""
1. 创建一个函数
2. 通过user_id这个字段过滤出当前用户的所有的浏览历史，从当前的这组数据中 获取house_id  和 score
3. 对获取到的数据进行组装，即{1: {123:4, 234:2} }==>{u_id: {house_id: score, house_id:score.....}}
"""
def get_user_info(user_id):
    # 使用SQL语句完成数据库的查询
    sql = 'select user_id, house_id, score from house_recommend where user_id = "{}"'.format(user_id)
    result = query_data(sql)
    data = {}
    for info in result:
        if info[0] not in data.keys():
            data[info[0]] = {info[1]: info[2]}
        else:
            data[info[0]][info[1]] = info[2]
    return data

# 获取两个用户的相似度
"""
1. 创建一个函数
2. 获取两个用户的 各自的浏览记录
3. 后去两个用户共同的浏览过的房源
4. 使用皮尔逊相关系数的公式获取两个用户的相似度
"""


def pearson_sim(user1, sim_user):
    # 获取两个用户的 各自的浏览记录
    user1_info = get_user_info(user1)
    user2_info = get_user_info(sim_user)
    if int(user1) not in user1_info or int(sim_user) not in user2_info:
        return 0
    user1_data = user1_info[int(user1)]
    user2_data = user2_info[int(sim_user)]
    # 定义空列表，用于保存两个用户共同的浏览过的房源
    common = []
    for key in user1_data.keys():
        if key in user2_data.keys():
            common.append(key)
    # 如果没有共同评论过的房源就返回0
    if len(common) == 0:
        return 0
    # 统计相同房源的数量
    n = len(common)
    # 计算评分和Ex和Ey
    user1_sum = sum([user1_data[hid] for hid in common])
    user2_sum = sum([user2_data[hid] for hid in common])
    # 计算评分的平方和 E(x)^2 E(y)^2
    pow_sum1 = sum([pow(user1_data[hid], 2) for hid in common])
    pow_sum2 = sum([pow(user2_data[hid], 2) for hid in common])

    # 计算乘积的和
    PSum = sum([float(user1_data[hid] * float(user2_data[hid])) for hid in common])

    # 组装成分子
    molecule = PSum - (user1_sum * user2_sum / n)
    # 组装成分母
    denominator = sqrt(pow_sum1 - pow(user1_sum, 2) / n) * (pow_sum2 - pow(user2_sum, 2) / n)

    if denominator == 0:
        return 0
    result = molecule / denominator

    return result


# 获取相似度在前十名的用户
"""
1. 创建一个函数
2. 获取推荐表中的全部的用户的ID
3. 遍历全部用户的ID获取除自己之外的所有用户的相似度
4. 使用sort()函数来进行降序排序 获取前十名的用户ID
"""
def top10_similar(UserID):
    #  获取推荐表中的全部的用户的ID
    total_u_id = get_total_u_id()

    # 计算当前用户与其他用户的相似度
    res = []
    for u_id in total_u_id:
        if int(UserID) != u_id:
            similar = pearson_sim(int(UserID), int(u_id))
            if similar > 0:
                res.append((u_id, similar))
    # 将所有用户ID降序排列
    res.sort(key=lambda val: val[1], reverse=True)
    return res[:10]

# 获取推荐的房源
"""
1. 创建一个函数
2. 获取相似度最高的用户 通过这个用户 获取他完整的 浏览记录
3. 获取当前这个用户的 完整浏览记录
4. 判断 当前用户中没有  但是在 相似用户中 评价最高的房源
5. 按照 评分 使用sort来进行排序 降序排序 获取前6个
"""


def recommend(user):
    # 协同过滤优化：
    # 旧逻辑只取“最相似的一个用户”的浏览记录，推荐结果容易单一。
    # 新逻辑使用 Top10 相似用户的相似度作为权重，对候选房源进行加权汇总。
    similar_users = top10_similar(user)
    if len(similar_users) == 0:
        return None

    user_info = get_user_info(user)
    if int(user) not in user_info:
        return None

    user_data = user_info[int(user)]
    weighted_scores = {}
    sim_sums = {}

    for sim_user, sim_value in similar_users:
        sim_info = get_user_info(sim_user)
        if int(sim_user) not in sim_info:
            continue
        for house_id, score in sim_info[int(sim_user)].items():
            if house_id in user_data:
                continue
            weighted_scores[house_id] = weighted_scores.get(house_id, 0) + score * sim_value
            sim_sums[house_id] = sim_sums.get(house_id, 0) + abs(sim_value)

    recommendata = []
    for house_id, weighted_score in weighted_scores.items():
        if sim_sums.get(house_id):
            recommendata.append((house_id, round(weighted_score / sim_sums[house_id], 4)))

    recommendata.sort(key=lambda val: val[1], reverse=True)
    return recommendata[:6] if recommendata else None


if __name__ == '__main__':
    recommend(1)
