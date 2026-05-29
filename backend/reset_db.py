import os
from dotenv import load_dotenv
from app import app, seed_db
from models import db

load_dotenv()

with app.app_context():
    print("Dropping all tables...")
    db.drop_all()
    print("Creating all tables...")
    db.create_all()
    print("Seeding node types...")
    seed_db()
    print("Database reset complete.")
