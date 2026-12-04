"""Plain-English error messages for the API (R-API-01)."""

from collections.abc import Sequence
from typing import Any

from fastapi import HTTPException

FIELD_LABELS = {
    "name": "Name",
    "organization_id": "Organization",
    "contact_id": "Contact",
    "deal_id": "Deal",
    "value": "Value",
    "probability": "Probability",
    "stage": "Stage",
    "status": "Status",
    "email": "Email",
    "type": "Type",
    "description": "Description",
    "occurred_at": "When it happened",
    "close_date": "Close date",
    "follow_up_date": "Follow-up date",
}


def validation_message(errors: Sequence[Any]) -> str:
    """Turn Pydantic's errors into one sentence, using the first error."""
    if not errors:
        return "Something in the request isn't right."
    error = errors[0]
    loc = [str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")]
    field = loc[-1] if loc else ""
    label = FIELD_LABELS.get(field, field.replace("_", " ").capitalize() or "A value")
    kind = error.get("type", "")
    if kind == "missing":
        return f"{label} is required."
    if kind == "value_error":
        return str(error.get("msg", "")).removeprefix("Value error, ")
    if kind == "literal_error" or kind == "enum":
        return f"{label} isn't one of the allowed values."
    if kind.startswith("int") or kind.startswith("float"):
        return f"{label} must be a whole number."
    if kind.startswith("date") or kind.startswith("datetime"):
        return f"{label} must be a valid date."
    if kind == "extra_forbidden":
        return f"{label} can't be changed here."
    return f"{label}: {error.get('msg', 'is not valid')}."


def not_found(what: str) -> HTTPException:
    return HTTPException(status_code=404, detail=f"That {what} doesn't exist. It may have been deleted.")


def bad_request(message: str) -> HTTPException:
    return HTTPException(status_code=400, detail=message)


def conflict(message: str, **extra: Any) -> HTTPException:
    detail: Any = message if not extra else {"message": message, **extra}
    return HTTPException(status_code=409, detail=detail)


# ---------------------------------------------------------------- field cleaning for request models

import re  # noqa: E402

from pydantic import ValidationInfo  # noqa: E402

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def label(info: ValidationInfo) -> str:
    return FIELD_LABELS.get(info.field_name or "", (info.field_name or "This field").replace("_", " ").capitalize())


def required_text(value: str | None, info: ValidationInfo) -> str:
    """Trimmed text that can't be empty."""
    value = (value or "").strip()
    if not value:
        raise ValueError(f"{label(info)} is required.")
    return value


def optional_text(value: str | None) -> str | None:
    """Trimmed text, or None if empty."""
    if value is None:
        return None
    value = value.strip()
    return value or None


def optional_email(value: str | None) -> str | None:
    value = optional_text(value)
    if value is not None and not EMAIL.match(value):
        raise ValueError("Enter a valid email address, like name@company.com.")
    return value


def count_of(n: int, one: str, many: str) -> str:
    """"1 deal", "2 deals"."""
    return f"{n} {one if n == 1 else many}"
