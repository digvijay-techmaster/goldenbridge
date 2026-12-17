from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.core.database import engine
from app.core.errors import Forbidden, IllegalState, NotFound
from app.modules.emergencies.router import router as emergencies_router
from app.modules.matching.router import router as matching_router

app = FastAPI(
    title="GoldenBridge API",
    version="0.2.0",
    description="Golden-hour hospital matching and blood donor matching. Call 112 first.",
)
app.include_router(emergencies_router)
app.include_router(matching_router)


# Turn our own error types into clear HTTP answers.
@app.exception_handler(NotFound)
async def not_found_handler(request: Request, error: NotFound):
    return JSONResponse(status_code=404, content={"error": "not_found", "detail": str(error)})


@app.exception_handler(IllegalState)
async def illegal_state_handler(request: Request, error: IllegalState):
    return JSONResponse(status_code=409, content={"error": "wrong_state", "detail": str(error)})


@app.exception_handler(Forbidden)
async def forbidden_handler(request: Request, error: Forbidden):
    return JSONResponse(status_code=403, content={"error": "forbidden", "detail": str(error)})


@app.exception_handler(IntegrityError)
async def integrity_handler(request: Request, error: IntegrityError):
    # The database refused a change (for example two people grabbed the same donor).
    return JSONResponse(
        status_code=409,
        content={"error": "conflict", "detail": "The data changed while you were working. Try again."},
    )


@app.get("/", tags=["health"])
async def root():
    return {"message": "GoldenBridge is alive"}


@app.get("/healthz", tags=["health"])
async def healthz():
    """Is the app running?"""
    return {"status": "ok"}


@app.get("/readyz", tags=["health"])
async def readyz():
    """Can the app reach its database?"""
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
    except Exception:
        raise HTTPException(status_code=503, detail="database not reachable")
    return {"status": "ready", "database": "ok"}
