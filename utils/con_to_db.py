from pymysql import connect

USERNAME = 'root'
PASSWORD = 'root'
HOST = 'localhost'
PORT = 3306
DATABASE = 'house'


def query_data(sql_str):
    conn = None
    cur = None
    try:
        conn = connect(
            user=USERNAME,
            password=PASSWORD,
            host=HOST,
            port=PORT,
            database=DATABASE,
        )
        cur = conn.cursor()
        cur.execute(sql_str)
        conn.commit()
        return cur.fetchall()
    except Exception as e:
        print(e)
        return []
    finally:
        if cur:
            cur.close()
        if conn:
            conn.close()
