"""Authentication, user profile, and onboarding Pydantic schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator


class LoginRequest(BaseModel):
    """Sign-in payload matching apps/web LoginCredentials."""

    model_config = ConfigDict(populate_by_name=True)

    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=256)
    rememberMe: bool = Field(
        default=True,
        validation_alias=AliasChoices("rememberMe", "remember_me"),
    )

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned


class RegisterRequest(BaseModel):
    """Registration payload accepting both camelCase and snake_case keys."""

    model_config = ConfigDict(populate_by_name=True)

    fullName: str = Field(
        min_length=2,
        max_length=150,
        validation_alias=AliasChoices("fullName", "full_name"),
    )
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=256)
    acceptedTerms: bool = Field(
        default=True,
        validation_alias=AliasChoices("acceptedTerms", "accepted_terms"),
    )

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned


class ForgotPasswordRequest(BaseModel):
    """Forgot-password request payload."""

    email: str = Field(min_length=3, max_length=255)


class ExecutionPreferencesSchema(BaseModel):
    """User execution safety preferences collected during onboarding."""

    requireApprovalForSensitiveActions: bool = True
    previewExecutionPlanBeforeRun: bool = True
    saveDetailedActivityLogs: bool = True
    desktopNotifications: bool = False


class OnboardingPayload(BaseModel):
    """Onboarding profile payload matching apps/web OnboardingData."""

    fullName: str = Field(min_length=2, max_length=150)
    avatarDataUrl: str = ""
    country: str = ""
    timezone: str = "UTC"
    professionalRole: str = ""
    interests: list[str] = Field(default_factory=list)
    automationGoals: str = ""
    additionalTaskNotes: str = ""
    preferredProvider: str = "google_gemini"
    aiExecutionLocation: Literal["local", "cloud", "hybrid"] = "cloud"
    language: str = "en"
    executionPreferences: ExecutionPreferencesSchema = Field(
        default_factory=ExecutionPreferencesSchema
    )


class UserProfileResponse(BaseModel):
    """Safe user profile serialized to apps/web UserProfile."""

    id: str
    fullName: str
    email: str
    avatarDataUrl: str | None = None
    role: Literal["user", "admin"]
    platformRoleId: str | None = None
    platformRoleName: str | None = None
    onboardingCompleted: bool
    createdAt: str


class AuthSessionResponse(BaseModel):
    """Session payload matching apps/web AuthSession plus optional Bearer token."""

    user: UserProfileResponse
    isMockSession: bool = False
    rememberMe: bool = True
    tokenType: Literal["Bearer"] = "Bearer"
    accessToken: str
    expiresAt: str
