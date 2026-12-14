"""
Device APIs — namespace for physical/logical equipment.

Current:
  /device/printers  — 3D printer fleet CRUD, discovery, import
  (implementation: ``device/printers.py``)

Future examples (not yet mounted):
  /device/cnc
  /device/sensors
"""
from fastapi import APIRouter

from app.api.v1.endpoints.device import printers

router = APIRouter()

router.include_router(
    printers.router,
    prefix="/printers",
    tags=["device-printers"],
)
