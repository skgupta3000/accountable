"""Query parameters shared by the list endpoints (R-API-02)."""

from dataclasses import dataclass
from typing import Literal

from fastapi import Query


@dataclass
class ListParams:
    q: str | None = Query(None, description="Search text")
    sort: str | None = Query(None, description="Column to sort by")
    dir: Literal["asc", "desc"] | None = Query(None, description="Sort direction")
    page: int = Query(1, ge=1)
    page_size: int = Query(50, ge=1, le=200)

    def as_kwargs(self) -> dict:
        return {"q": self.q, "sort": self.sort, "direction": self.dir, "page": self.page, "page_size": self.page_size}
