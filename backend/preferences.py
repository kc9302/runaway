import sqlite3
from typing import Optional
from fastapi import APIRouter
from pydantic import BaseModel
from .storage import connection
router = APIRouter(prefix='/api/preferences')
class Preferences(BaseModel):
    routes: Optional[bool] = None
    labels: Optional[bool] = None
    sound: Optional[bool] = None
    suggestions: Optional[bool] = None
    intermediate: Optional[bool] = None
    advanced: Optional[bool] = None
def settings(db):
    db.execute('CREATE TABLE IF NOT EXISTS map_preferences (name TEXT PRIMARY KEY, enabled INTEGER NOT NULL)')
    return {**{'routes': True, 'labels': True, 'sound': True, 'suggestions': True, 'intermediate': True, 'advanced': True}, **{
        row['name']: bool(row['enabled']) for row in db.execute('SELECT name, enabled FROM map_preferences')
    }}
@router.get('')
def get_settings():
    with connection() as db:
        return settings(db)
@router.patch('')
def update_settings(p: Preferences):
    with connection() as db:
        settings(db)
        for name in ('routes', 'labels', 'sound', 'suggestions', 'intermediate', 'advanced'):
            value = getattr(p, name)
            if value is not None:
                db.execute('INSERT OR REPLACE INTO map_preferences(name,enabled) VALUES(?,?)', (name, int(value)))
        return settings(db)
