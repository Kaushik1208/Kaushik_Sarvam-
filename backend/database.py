"""SQLite locally, persistent PostgreSQL on serverless hosts."""
import os
import re
import sqlite3
from contextlib import contextmanager


class Row(dict):
    """Match the name and index access used by sqlite3.Row."""
    def __getitem__(self, key):
        if isinstance(key, int):
            return tuple(self.values())[key]
        return super().__getitem__(key)


class Cursor:
    def __init__(self, cursor, returning=False):
        self.cursor = cursor
        self.rowcount = cursor.rowcount
        self.lastrowid = cursor.fetchone()["id"] if returning else None

    def fetchone(self):
        row = self.cursor.fetchone()
        return Row(row) if row is not None else None

    def fetchall(self):
        return [Row(row) for row in self.cursor.fetchall()]


class PostgresConnection:
    def __init__(self, conn):
        self.conn = conn

    def execute(self, sql, parameters=()):
        sql = sql.strip()
        returning = bool(re.match(r"INSERT INTO (people|posts|members)\s*\(", sql, re.I))
        if returning:
            sql += " RETURNING id"
        return Cursor(self.conn.execute(sql.replace('?', '%s'), parameters), returning)

    def executescript(self, script):
        # The app's initialization scripts are static, simple SQLite DDL.
        schema = re.sub(r'INTEGER PRIMARY KEY(?: AUTOINCREMENT)?(?=\s*[,\)])', 'BIGSERIAL PRIMARY KEY', script)
        # Composite PKs and manually assigned IDs remain ordinary integers.
        schema = re.sub(r'\bBLOB\b', 'BYTEA', schema)
        schema = schema.replace('TEXT UNIQUE COLLATE NOCASE', 'TEXT NOT NULL UNIQUE')
        schema = re.sub(r'\b(seen|sent|expiry) INTEGER\b', r'\1 DOUBLE PRECISION', schema)
        schema = re.sub(r'\b(member_id|sender|recipient|person|post) INTEGER\b', r'\1 BIGINT', schema)
        for statement in schema.split(';'):
            if statement.strip():
                self.conn.execute(statement)
        if 'CREATE TABLE IF NOT EXISTS people' in script:
            self.conn.execute('CREATE UNIQUE INDEX IF NOT EXISTS people_name_ci ON people (lower(name))')


@contextmanager
def connect_database(path):
    url = os.getenv('DATABASE_URL') or os.getenv('POSTGRES_URL')
    if url:
        import psycopg
        from psycopg.rows import dict_row
        with psycopg.connect(url, connect_timeout=10, row_factory=dict_row) as conn:
            if os.getenv('ROOTS_PUBLIC_DEMO') == '1':
                # Isolate the public demonstration from existing private accounts and data.
                conn.execute("SELECT pg_advisory_xact_lock(823016725)")
                conn.execute("CREATE SCHEMA IF NOT EXISTS roots_public_demo")
                conn.execute("SET LOCAL search_path TO roots_public_demo")
                conn.commit()
                conn.execute("SET LOCAL search_path TO roots_public_demo")
            yield PostgresConnection(conn)
    else:
        if os.getenv('VERCEL') == '1':
            raise RuntimeError('Configure DATABASE_URL for persistent Roots & Rings storage.')
        path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(path, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute('PRAGMA foreign_keys = ON')
        try:
            with conn:
                yield conn
        finally:
            conn.close()
