# 房源信息展示系统

这是一个基于 Flask 的房源信息展示系统，包含房源首页、搜索列表、详情页、用户中心、收藏/浏览记录、推荐房源、价格趋势图表、地图找房和 AI 房源分析助手。

## 1. 运行环境

建议环境：

- Windows 10/11
- Python 3.10 及以上，当前项目已在 Python 3.14 环境下做过语法检查
- MySQL 5.7/8.0
- 浏览器：Chrome、Edge 或其他现代浏览器

检查 Python：

```powershell
python --version
```

## 2. 项目目录

```text
house - 副本/
├─ app.py                    # Flask 应用入口
├─ settings.py               # 数据库配置
├─ settings.local.json       # 本地 DeepSeek Key 配置
├─ models.py                 # 数据库模型
├─ index_page.py             # 首页模块
├─ list_page.py              # 搜索、列表、筛选、排序模块
├─ detail_page.py            # 房源详情、图表数据接口、推荐入口
├─ user.py                   # 登录、注册、收藏、浏览记录
├─ map_page.py               # 地图找房接口
├─ ai_compare.py             # AI 房源总结/对比接口
├─ templates/                # HTML 模板
├─ static/                   # CSS、JS、图片资源
└─ utils/                    # 数据库工具、推荐算法、回归预测
```

## 3. 安装依赖

进入项目目录：

```powershell
cd "C:\Users\27617\Desktop\house - 副本"
```

建议创建虚拟环境：

```powershell
python -m venv .venv
.\.venv\Scripts\activate
```

安装依赖：

```powershell
pip install -r requirements.txt
```

如果安装较慢，可使用国内镜像：

```powershell
pip install -r requirements.txt -i https://pypi.tuna.tsinghua.edu.cn/simple
```

当前 `requirements.txt` 包含：

```text
flask
flask-sqlalchemy
pymysql
scikit-learn
numpy
```

## 4. 数据库配置

项目默认使用 MySQL，配置文件为：

```text
settings.py
```

默认连接地址：

```python
SQLALCHEMY_DATABASE_URI = 'mysql://root:root@127.0.0.1:3306/house'
```

含义：

- 数据库类型：MySQL
- 用户名：`root`
- 密码：`root`
- 地址：`127.0.0.1`
- 端口：`3306`
- 数据库名：`house`

启动前请确保：

1. MySQL 服务已启动。
2. 已创建数据库 `house`。
3. 数据库中存在项目所需表，例如：
   - `house_info`
   - `user_info`
   - `house_recommend`
4. 表中已有房源数据，否则页面会没有可展示数据。

创建数据库示例：

```sql
CREATE DATABASE house DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
```

如果你的 MySQL 用户名、密码或数据库名不同，请修改 `settings.py`：

```python
SQLALCHEMY_DATABASE_URI = 'mysql://用户名:密码@127.0.0.1:3306/数据库名'
```

## 5. DeepSeek API Key 配置

AI 房源总结和 AI 多房源对比接口位于：

```text
ai_compare.py
```

系统读取 Key 的顺序：

1. 优先读取系统环境变量 `DEEPSEEK_API_KEY`
2. 如果没有环境变量，则读取项目根目录 `settings.local.json`
3. 如果仍未配置，则返回本地兜底分析，不会调用 DeepSeek

推荐本地配置方式：

打开：

```text
settings.local.json
```

写入：

```json
{
  "DEEPSEEK_API_KEY": "你的 DeepSeek API Key"
}
```

注意：

- 修改 `settings.local.json` 后，需要重启 Flask 才会生效。
- 不要把 Key 写入前端 JS、HTML 模板或公开文档。
- 如果 Key 曾经截图暴露，建议在 DeepSeek 控制台重新生成。

## 6. 启动项目

在项目目录下执行：

```powershell
python app.py
```

启动成功后终端会显示类似：

```text
* Running on http://127.0.0.1:5001
```

浏览器访问：

```text
http://127.0.0.1:5001
```

常用页面：

```text
首页：http://127.0.0.1:5001/
最新房源：http://127.0.0.1:5001/list/pattern/1
热门房源：http://127.0.0.1:5001/list/hot_house/1
地图找房：http://127.0.0.1:5001/map
```

停止项目：

```text
在终端中按 Ctrl + C
```

## 7. 已实现的主要功能

### 7.1 房源搜索与筛选

代码位置：

- `list_page.py`
- `templates/_filter_bar.html`
- `templates/list.html`
- `templates/search_list.html`

功能：

- 多字段全文式搜索：标题、区域、商圈、小区、交通、亮点、周边、出行信息
- 相关度排序
- 租金区间筛选
- 面积区间筛选
- 户型筛选
- 整租/合租筛选
- 价格排序
- 面积排序
- 发布时间排序
- 热度排序

### 7.2 首页市场概览

代码位置：

- `index_page.py`
- `templates/index.html`
- `static/css/upgrade.css`

功能：

- 平均月租统计
- 平均面积统计
- 覆盖商圈数量
- 可选户型数量
- 热门商圈快捷入口

### 7.3 房源详情

代码位置：

- `detail_page.py`
- `templates/detail_page.html`
- `static/js/upgrade.js`

功能：

- 房源基础信息展示
- 配套设施展示
- 收藏房源
- 推荐房源
- 租房成本助手
- AI 单房源总结

### 7.4 地图找房

代码位置：

- `map_page.py`
- `templates/map.html`
- `static/js/map-finder.js`
- `static/css/map.css`

功能：

- 地图房源点位
- 二维/卫星底图切换
- 地图关键词筛选
- 地图租金筛选
- 地图户型筛选
- 通勤圈找房
- 热点房源红点
- 普通房源蓝点
- 鼠标悬停显示房源名
- 左侧房源列表独立滚动
- AI 选中房源跳转地图对比

### 7.5 AI 房源助手

代码位置：

- `ai_compare.py`
- `static/js/ai-compare.js`
- `static/css/upgrade.css`

功能：

- AI 多房源对比
- AI 单房源总结
- 支持填写通勤目的地
- 支持填写额外关注点
- 悬浮窗可拖动
- 最小化为悬浮球
- 聊天区域高度可调
- 地图对比快捷跳转

### 7.6 用户中心

代码位置：

- `user.py`
- `templates/user_page.html`

功能：

- 用户注册
- 用户登录
- 用户退出
- 用户资料修改
- 收藏房源
- 取消收藏
- 收藏夹分页
- 浏览记录分页
- 清空浏览记录

### 7.7 推荐算法

代码位置：

- `utils/pearson_recommend.py`
- `detail_page.py`

功能：

- 基于用户浏览行为的协同过滤推荐
- 使用 Pearson 相似度计算用户相似度
- 使用 TopN 相似用户加权推荐，避免只依赖单个用户导致推荐结果单一
- 无相似用户时回退到同小区/同地址热门房源

### 7.8 图表交互增强

代码位置：

- `static/js/f_data.js`
- `static/js/show_data_pie.js`
- `static/js/show_column_data.js`
- `static/js/show_broken_line_data.js`

功能：

- 图表自适应窗口大小
- 图表保存为图片
- 数据视图
- 图表还原
- 折线/柱状切换
- 时间轴缩放
- 鼠标悬停提示

## 8. 常见问题

### 8.1 页面 500，提示 MySQL 连接失败

原因：

- MySQL 没有启动
- 用户名或密码不正确
- 数据库 `house` 不存在
- 端口不是 3306

处理：

1. 启动 MySQL。
2. 检查 `settings.py` 中的数据库连接。
3. 确认数据库和表存在。

### 8.2 AI 显示“未检测到 DEEPSEEK_API_KEY”

原因：

- `settings.local.json` 里没有填写 Key
- 修改 Key 后没有重启 Flask

处理：

1. 打开 `settings.local.json`
2. 填入：

```json
{
  "DEEPSEEK_API_KEY": "你的 DeepSeek API Key"
}
```

3. 停止 Flask 并重新运行：

```powershell
python app.py
```

### 8.3 DeepSeek 返回鉴权失败

原因：

- Key 填错
- Key 已失效
- Key 不是 DeepSeek 平台生成
- Key 已被重置或额度异常

处理：

- 到 DeepSeek 控制台重新生成 Key
- 更新 `settings.local.json`
- 重启 Flask

### 8.4 地图没有房源点

原因：

- 数据库没有房源数据
- 筛选条件过严
- `/api/map/houses` 接口无法连接数据库

处理：

- 清空地图筛选条件
- 检查数据库
- 打开浏览器开发者工具查看接口返回

## 9. 开发与验证命令

Python 语法检查：

```powershell
python -m py_compile app.py ai_compare.py map_page.py index_page.py list_page.py detail_page.py user.py
```

JS 语法检查：

```powershell
node --check static/js/ai-compare.js
node --check static/js/map-finder.js
node --check static/js/upgrade.js
```

启动项目：

```powershell
python app.py
```

## 10. 备注

- 本项目地图坐标目前基于房源文本生成稳定模拟坐标。
- 如果后续数据库增加真实 `lat`、`lng` 字段，可替换 `map_page.py` 中的坐标生成逻辑。
- 生产环境不建议使用 Flask 自带开发服务器，应改用 WSGI 服务部署。
