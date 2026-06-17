from flask import Flask
from settings import Config, db
from models import House, Recommend, User
from index_page import index_page
from list_page import list_page
from detail_page import detail_page
from user import user_page
from map_page import map_page
from ai_compare import ai_compare

app = Flask(__name__)
app.config.from_object(Config)
db.init_app(app)


# 将蓝图注册到app中
app.register_blueprint(index_page, url_prefix='/')
app.register_blueprint(list_page, url_prefix='/')
app.register_blueprint(detail_page, url_prefix='/')
app.register_blueprint(user_page, url_prefix='/')
app.register_blueprint(map_page, url_prefix='/')
app.register_blueprint(ai_compare, url_prefix='/')


def ensure_database_tables():
    """Create missing application tables before the first request hits them."""
    with app.app_context():
        db.create_all()


if __name__ == '__main__':
    ensure_database_tables()
    app.run(debug=app.config.get('DEBUG', False), port=5001)
