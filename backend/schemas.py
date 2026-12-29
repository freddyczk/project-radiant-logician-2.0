"""Pydantic v2 request validation models for the Tama-Neko 2.1 API."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from backend.catalog import DEFAULT_COLLAR_COLOR, MAX_PET_LEVEL

FactCategory = Literal["Hobby", "Job", "Family", "Habit", "Goal", "Personal"]
CareAction = Literal["feed", "pet", "play", "bless"]

_CATEGORY_CANONICAL: dict[str, str] = {
    "hobby": "Hobby",
    "job": "Job",
    "family": "Family",
    "habit": "Habit",
    "goal": "Goal",
    "personal": "Personal",
}


def _normalize_non_empty_text(value: str, field_name: str, min_len: int, max_len: int) -> str:
    """Trim text and enforce clean non-empty length bounds."""
    cleaned = value.strip()
    if len(cleaned) < min_len:
        raise ValueError(f"{field_name} must be at least {min_len} character(s) after trimming.")
    if len(cleaned) > max_len:
        raise ValueError(f"{field_name} must be at most {max_len} characters.")
    return cleaned


class AuthRequest(BaseModel):
    """Email + password payload for signup and login."""

    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or cleaned.startswith("@") or cleaned.endswith("@"):
            raise ValueError("Please provide a valid email address.")
        local_part, _, domain_part = cleaned.partition("@")
        if not local_part or "." not in domain_part or domain_part.startswith(".") or domain_part.endswith("."):
            raise ValueError("Please provide a valid email address.")
        return cleaned


class PetCreateRequest(BaseModel):
    """Request payload to adopt a new realistic lucky pet from the 3,600-combo catalog."""

    name: str = Field(..., min_length=1, max_length=40)
    species: str = Field(..., min_length=1, max_length=32)
    trait_primary: str = Field(..., min_length=1, max_length=32)
    trait_secondary: str = Field(..., min_length=1, max_length=32)
    trait_tertiary: str = Field(..., min_length=1, max_length=32)
    collar_color: str = Field(default=DEFAULT_COLLAR_COLOR, min_length=1, max_length=32)
    set_active: bool = True

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "name", 1, 40)

    @field_validator("species", "trait_primary", "trait_secondary", "trait_tertiary", "collar_color")
    @classmethod
    def normalize_trait(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not cleaned:
            raise ValueError("Appearance fields cannot be blank.")
        return cleaned


class PetUpdateRequest(BaseModel):
    """Partial update payload for renaming, customizing, toggling flags, stats, or care actions."""

    name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    species: Optional[str] = Field(default=None, min_length=1, max_length=32)
    trait_primary: Optional[str] = Field(default=None, min_length=1, max_length=32)
    trait_secondary: Optional[str] = Field(default=None, min_length=1, max_length=32)
    trait_tertiary: Optional[str] = Field(default=None, min_length=1, max_length=32)
    collar_color: Optional[str] = Field(default=None, min_length=1, max_length=32)
    action: Optional[CareAction] = None
    is_active: Optional[bool] = None
    is_favorite: Optional[bool] = None
    affinity: Optional[int] = Field(default=None, ge=0, le=100)
    level: Optional[int] = Field(default=None, ge=1, le=MAX_PET_LEVEL)
    fortune_level: Optional[int] = Field(default=None, ge=1, le=MAX_PET_LEVEL)

    @field_validator("name")
    @classmethod
    def validate_optional_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return _normalize_non_empty_text(value, "name", 1, 40)

    @field_validator("species", "trait_primary", "trait_secondary", "trait_tertiary", "collar_color")
    @classmethod
    def normalize_optional_trait(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip().lower()
        if not cleaned:
            raise ValueError("Appearance fields cannot be blank.")
        return cleaned

    @field_validator("action", mode="before")
    @classmethod
    def normalize_action(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().lower()
        return value


class FactCreateRequest(BaseModel):
    """Request payload to manually add a memory fact for a pet."""

    category: FactCategory
    detail: str = Field(..., min_length=1, max_length=240)

    @field_validator("category", mode="before")
    @classmethod
    def normalize_category(cls, value: object) -> object:
        if isinstance(value, str):
            canonical = _CATEGORY_CANONICAL.get(value.strip().lower())
            if canonical:
                return canonical
        return value

    @field_validator("detail")
    @classmethod
    def validate_detail(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "detail", 1, 240)


class FactUpdateRequest(BaseModel):
    """Partial update payload to edit an existing owner memory fact."""

    category: Optional[FactCategory] = None
    detail: Optional[str] = Field(default=None, min_length=1, max_length=240)

    @field_validator("category", mode="before")
    @classmethod
    def normalize_optional_category(cls, value: object) -> object:
        if isinstance(value, str):
            canonical = _CATEGORY_CANONICAL.get(value.strip().lower())
            if canonical:
                return canonical
        return value

    @field_validator("detail")
    @classmethod
    def validate_optional_detail(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return _normalize_non_empty_text(value, "detail", 1, 240)


class ChatRequest(BaseModel):
    """User message sent to a pet in chat."""

    message: str = Field(..., min_length=1, max_length=1000)

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "message", 1, 1000)
