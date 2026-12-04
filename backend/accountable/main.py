"""The FastAPI app. Area routers are mounted under /api; the database is seeded on first start."""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from . import config, seed
from .crm import router as crm_router
from .db import make_engine, metadata
from .errors import validation_message


def open_database(path: Path):
    """An engine for `path`, creating the tables, and the sample data if the file is new (R-SEED-06)."""
    is_new = not path.exists()
    engine = make_engine(path)
    metadata.create_all(engine)
    if is_new:
        with engine.begin() as conn:
            seed.build(conn)
    return engine


def create_app(db_path: Path | None = None, *, test_mode: bool | None = None) -> FastAPI:
    path = db_path or config.db_path()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if getattr(app.state, "engine", None) is None:
            app.state.engine = open_database(path)
        yield
        app.state.engine.dispose()

    app = FastAPI(title="Accountable", lifespan=lifespan)
    app.state.engine = None

    @app.exception_handler(RequestValidationError)
    async def plain_validation_errors(_request: Request, exc: RequestValidationError):
        # R-API-01: one plain sentence the UI can show as it is.
        return JSONResponse(status_code=422, content={"detail": validation_message(exc.errors())})

    api = APIRouter(prefix="/api")

    @api.get("/hello")
    def hello() -> dict:
        return {"message": "Hello from Accountable"}

    api.include_router(crm_router)

    if config.test_mode() if test_mode is None else test_mode:
        # Only for the end-to-end tests: put the test database back to a known state.
        @api.post("/test/reset")
        def reset_for_tests(request: Request, size: str = Query("demo", pattern="^(demo|full)$")) -> dict:
            built = seed.reset(request.app.state.engine, size)
            return {"deals": built.deals, "contacts": built.contacts}

    app.include_router(api)
    return app


app = create_app()
