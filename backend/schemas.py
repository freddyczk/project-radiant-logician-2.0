"""Pydantic v2 request validation models for Tama-Neko v2.2 Phase 2 (Lucky Tails Sanctuary)."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

from backend.catalog import (
    DEFAULT_COLLAR_COLOR,
    MAX_PET_LEVEL,
    MIN_WISHING_BOWL_COINS,
    normalize_trait_name,
)

FactCategory = Literal["Hobby", "Job", "Family", "Habit", "Goal", "Personal"]
CareAction = Literal["feed", "pet", "play", "bless"]
PetGender = Literal["female", "male", "neutral"]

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


def _validate_email_value(value: str) -> str:
    cleaned = value.strip().lower()
    if "@" not in cleaned or cleaned.startswith("@") or cleaned.endswith("@"):
        raise ValueError("Please provide a valid email address.")
    local_part, _, domain_part = cleaned.partition("@")
    if not local_part or "." not in domain_part or domain_part.startswith(".") or domain_part.endswith("."):
        raise ValueError("Please provide a valid email address.")
    return cleaned


class AuthRequest(BaseModel):
    """Email + password payload for login."""

    email: str = Field(..., min_length=3, max_length=254)
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return _validate_email_value(value)


class SignupRequest(AuthRequest):
    """Sign-up payload requiring explicit Terms & Privacy acceptance + optional home region."""

    consent_accepted: bool = False
    consent_version: str = Field(default="v2.2-global", min_length=1, max_length=40)
    display_name: Optional[str] = Field(default=None, max_length=40)
    home_region: Optional[str] = Field(default=None, max_length=32)

    @field_validator("home_region", mode="before")
    @classmethod
    def normalize_home_region(cls, value: object) -> Optional[str]:
        if value is None:
            return None
        cleaned = str(value).strip().lower()
        return cleaned or None


class ForgotPasswordRequest(BaseModel):
    """Request payload for sending a Supabase password recovery email."""

    email: str = Field(..., min_length=3, max_length=254)
    redirect_to: Optional[str] = Field(default=None, max_length=500)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value: str) -> str:
        return _validate_email_value(value)


class UpdatePasswordRequest(BaseModel):
    """Request payload for updating password during PASSWORD_RECOVERY."""

    new_password: str = Field(..., min_length=6, max_length=128)


class AvatarConfigPayload(BaseModel):
    """Custom kawaii SVG user avatar configuration (accepts canonical & legacy fields)."""

    gender: Literal["female", "male"] = "female"
    skinTone: Optional[str] = Field(default=None, max_length=32)
    skin_tone: Optional[str] = Field(default=None, max_length=32)
    hairstyle: Optional[str] = Field(default=None, max_length=32)
    hairColor: Optional[str] = Field(default=None, max_length=32)
    hair_color: Optional[str] = Field(default=None, max_length=32)
    attire: Optional[str] = Field(default=None, max_length=32)
    attireColor: Optional[str] = Field(default=None, max_length=32)
    attire_color: Optional[str] = Field(default=None, max_length=32)
    eyewear: Optional[str] = Field(default=None, max_length=32)
    headgear: Optional[str] = Field(default=None, max_length=32)
    accessory: Optional[str] = Field(default=None, max_length=32)


class NetworkingProfilePayload(BaseModel):
    """Optional opt-in real-life Fortune Networking Card settings."""

    show_on_fortune_world: bool = False
    job_role: str = Field(default="", max_length=80)
    industry: str = Field(default="", max_length=80)
    area_city: str = Field(default="", max_length=80)
    networking_goal: str = Field(default="Good Vibes Only", max_length=40)
    bio: str = Field(default="", max_length=240)


class ProfileUpdateRequest(BaseModel):
    """Partial update payload for My Profile (display name, custom avatar, networking card)."""

    display_name: Optional[str] = Field(default=None, max_length=40)
    avatar_config: Optional[AvatarConfigPayload] = None
    networking_profile: Optional[NetworkingProfilePayload] = None

    @field_validator("display_name")
    @classmethod
    def normalize_display_name(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        return value.strip()[:40]


class PetCreateRequest(BaseModel):
    """Location-locked Wishing Bowl adoption payload: Species guaranteed, 1-of-1 serial in current region."""

    name: str = Field(..., min_length=1, max_length=40)
    species: str = Field(..., min_length=1, max_length=32)
    trait_primary: str = Field(..., min_length=1, max_length=32)
    trait_secondary: str = Field(..., min_length=1, max_length=32)
    trait_tertiary: str = Field(..., min_length=1, max_length=32)
    collar_color: str = Field(default=DEFAULT_COLLAR_COLOR, min_length=1, max_length=32)
    gender: PetGender = "female"
    primary_trait: str = Field(default="Prosperous", min_length=1, max_length=32)
    coin_offering: int = Field(default=MIN_WISHING_BOWL_COINS, ge=MIN_WISHING_BOWL_COINS, le=9999)
    wishing_bowl: bool = True
    set_active: bool = True
    target_region: Optional[str] = Field(default=None, max_length=32)
    desired_serial: Optional[int] = Field(default=None, ge=1)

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

    @field_validator("gender", mode="before")
    @classmethod
    def normalize_gender(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("primary_trait", mode="before")
    @classmethod
    def normalize_primary_trait(cls, value: object) -> str:
        return normalize_trait_name(str(value) if value is not None else None)


class PetUpdateRequest(BaseModel):
    """Partial update payload for renaming, customizing, toggling flags, stats, or care actions."""

    name: Optional[str] = Field(default=None, min_length=1, max_length=40)
    species: Optional[str] = Field(default=None, min_length=1, max_length=32)
    trait_primary: Optional[str] = Field(default=None, min_length=1, max_length=32)
    trait_secondary: Optional[str] = Field(default=None, min_length=1, max_length=32)
    trait_tertiary: Optional[str] = Field(default=None, min_length=1, max_length=32)
    collar_color: Optional[str] = Field(default=None, min_length=1, max_length=32)
    gender: Optional[PetGender] = None
    primary_trait: Optional[str] = Field(default=None, min_length=1, max_length=32)
    action: Optional[CareAction] = None
    is_active: Optional[bool] = None
    is_main_pet: Optional[bool] = None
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

    @field_validator("action", "gender", mode="before")
    @classmethod
    def normalize_lower_enum(cls, value: object) -> object:
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @field_validator("primary_trait", mode="before")
    @classmethod
    def normalize_optional_primary_trait(cls, value: object) -> Optional[str]:
        if value is None:
            return None
        return normalize_trait_name(str(value))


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


class PlazaMessageCreateRequest(BaseModel):
    """Public message sent inside one of the 13 Fortune World plaza rooms."""

    content: str = Field(..., min_length=1, max_length=500)

    @field_validator("content")
    @classmethod
    def validate_content(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "content", 1, 500)


class PetFriendMatchRequest(BaseModel):
    """Request to run a daily Pet-Friend Match with another keeper in a plaza."""

    target_user_id: str = Field(..., min_length=8, max_length=64)
    target_pet_id: Optional[int] = Field(default=None, ge=1)

    @field_validator("target_user_id")
    @classmethod
    def validate_target_user_id(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("target_user_id cannot be blank.")
        return cleaned


class BoardPostCreateRequest(BaseModel):
    """Create a post on a Plaza's Anonymous Wishing Board or Fortune Opportunities Board."""

    plaza_id: str = Field(..., min_length=2, max_length=32)
    board_type: Literal["wishing", "fortune"]
    category: str = Field(default="Good Vibes", min_length=1, max_length=40)
    content: str = Field(..., min_length=3, max_length=400)
    is_anonymous: bool = False

    @field_validator("plaza_id")
    @classmethod
    def normalize_plaza(cls, value: str) -> str:
        return value.strip().lower()

    @field_validator("category")
    @classmethod
    def validate_category(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "category", 1, 40)

    @field_validator("content")
    @classmethod
    def validate_content(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "content", 3, 400)


class BoardBlessingCreateRequest(BaseModel):
    """Send a safe, encouraging blessing or offer to fulfill an anonymous wish."""

    message: str = Field(
        default="Sending warm blessings and steady momentum your way!",
        min_length=2,
        max_length=200,
    )

    @field_validator("message")
    @classmethod
    def validate_message(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "message", 2, 200)


class BoardReportCreateRequest(BaseModel):
    """Report a suspicious, unsafe, or spammy board post (auto-hides at 3 unique reports)."""

    reason: str = Field(
        default="Suspicious or unsafe content",
        min_length=3,
        max_length=200,
    )

    @field_validator("reason")
    @classmethod
    def validate_reason(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "reason", 3, 200)


class WorldTravelRequest(BaseModel):
    """Request to travel from current_region to another Fortune Place."""

    destination_region: str = Field(..., min_length=2, max_length=32)

    @field_validator("destination_region")
    @classmethod
    def normalize_dest(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "destination_region", 2, 32).lower()


class SetHomeRegionRequest(BaseModel):
    """One-time selection of permanent Home Origin for existing accounts."""

    home_region: str = Field(..., min_length=2, max_length=32)

    @field_validator("home_region")
    @classmethod
    def normalize_home(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "home_region", 2, 32).lower()


class CompanionGiftCreateRequest(BaseModel):
    """Send a cozy, non-commercial Gift / Pass On offer for an owned 1-of-1 companion."""

    pet_id: int = Field(..., ge=1)
    recipient_query: str = Field(..., min_length=1, max_length=80)
    coin_thank_you: int = Field(default=0, ge=0, le=9999)
    note: str = Field(default="", max_length=200)

    @field_validator("recipient_query")
    @classmethod
    def validate_recipient(cls, value: str) -> str:
        return _normalize_non_empty_text(value, "recipient_query", 1, 80)

    @field_validator("note")
    @classmethod
    def trim_note(cls, value: str) -> str:
        return value.strip()[:200]
