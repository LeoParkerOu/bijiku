"""Create a consistent SQLite fallback before the existing nightly data archive."""
import os
import sqlite3
from pathlib import Path

os.umask(0o077)
root = Path(__file__).resolve().parent / "data" / "journal"
if not (root / "index.sqlite").is_file():
    raise SystemExit(0)

tmp = root / "snapshot.tmp"
with sqlite3.connect("file:" + str(root / "index.sqlite") + "?mode=ro", uri=True) as src:
    with sqlite3.connect(tmp) as dst:
        src.backup(dst)
        if dst.execute("PRAGMA quick_check").fetchone()[0] != "ok":
            raise RuntimeError("Invalid journal snapshot")
        for uid, thumb in dst.execute("SELECT id,thumb FROM media WHERE note IS NOT NULL"):
            if not (root / uid).is_file() or (thumb and not (root / (uid + ".jpg")).is_file()):
                raise RuntimeError("Journal attachment missing")
dst.close()
src.close()
os.replace(tmp, root / "snapshot.sqlite")
