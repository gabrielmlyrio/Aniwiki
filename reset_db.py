import sqlite3
from pathlib import Path


def main() -> None:
    db_path = Path("animes.db")
    conn = sqlite3.connect(db_path)
    try:
        cur = conn.cursor()
        cur.execute("DELETE FROM animes")
        cur.execute("DELETE FROM sqlite_sequence WHERE name = ?", ("animes",))
        conn.commit()
        cur.execute("SELECT COUNT(*) FROM animes")
        count = cur.fetchone()[0]
        print(f"animes_count {count}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
