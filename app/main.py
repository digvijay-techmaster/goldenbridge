from fastapi import FastAPI, HTTPException
from sqlalchemy import text

from app.core.database import engine  
from app.modules.emergencies.router import router as emergencies_router
app = FastAPI(
    title="GoldenBridge API",
    version="0.1.0",
    description="Golden-hour hospital matching and blood donor matching. Call 112 first.",
)
app.include_router(emergencies_router)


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