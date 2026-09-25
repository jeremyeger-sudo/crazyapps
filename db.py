import sqlite3
from typing import Optional

DB_PATH = "agent_state.db"


def init_db(db_path: str = DB_PATH) -> None:
    """Initializes the SQLite database and ensures the processed_interactions table exists."""
    with sqlite3.connect(db_path) as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS processed_interactions (
                interaction_id TEXT PRIMARY KEY,
                interaction_type TEXT,
                response_sent TEXT,
                processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        """)
        conn.commit()


def is_processed(interaction_id: str, db_path: str = DB_PATH) -> bool:
    """Checks whether an interaction (e.g. comment_id) has already been processed."""
    with sqlite3.connect(db_path) as conn:
        cur = conn.cursor()
        cur.execute("SELECT 1 FROM processed_interactions WHERE interaction_id = ?", (interaction_id,))
        return cur.fetchone() is not None


def mark_processed(
    interaction_id: str,
    interaction_type: str,
    response_sent: Optional[str] = None,
    db_path: str = DB_PATH,
) -> None:
    """Marks an interaction as processed in the database."""
    with sqlite3.connect(db_path) as conn:
        conn.execute(
            """
            INSERT OR REPLACE INTO processed_interactions 
            (interaction_id, interaction_type, response_sent) 
            VALUES (?, ?, ?)
            """,
            (interaction_id, interaction_type, response_sent),
        )
        conn.commit()
