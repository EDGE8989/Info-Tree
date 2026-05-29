"""Vercel Serverless Function entry point.

Vercel discovers this file at ``api/index.py`` and exposes it as a
Serverless Function.  Every ``/api/*`` request is routed here via the
``rewrites`` configuration in ``vercel.json``.

The module simply imports the Flask ``app`` object from the backend
package so that Vercel can invoke it as a WSGI application.
"""

import os
import sys
from pathlib import Path

# Resolve the repository root (parent of ``api/``)
ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_DIR = ROOT_DIR / "backend"

# Make the backend package importable
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Tell the Flask app it is running on Vercel
os.environ.setdefault("VERCEL", "1")

# Import the Flask app – Vercel calls ``app`` as the WSGI handler
from app import app  # noqa: E402
