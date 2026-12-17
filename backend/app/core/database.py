from collections.abc import AsyncIterator

from sqlalchemy.ext.asyncio import AsyncConnection, create_async_engine

from app.core.config import settings

engine = create_async_engine(settings.database_url, pool_size=5, max_overflow=5, pool_pre_ping=True)


async def get_connection() -> AsyncIterator[AsyncConnection]:
    """Give each request its own database connection.
    The code that changes data calls `await conn.commit()` itself."""
    async with engine.connect() as connection:
        yield connection
