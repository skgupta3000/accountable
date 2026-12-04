"""The CRM area. All CRM routes are mounted through this one router (R-API-18),
so sign-in can later be added here as a single dependency."""

from fastapi import APIRouter

from . import activities, contacts, dashboard, deals, organizations, pipeline

router = APIRouter()
for area in (organizations, contacts, deals, activities, pipeline, dashboard):
    router.include_router(area.router)
