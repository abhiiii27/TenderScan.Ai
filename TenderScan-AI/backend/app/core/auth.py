import logging
import os
from dataclasses import dataclass
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)
bearer_scheme = HTTPBearer(auto_error=False)

_firebase_initialized = False


@dataclass
class AuthenticatedUser:
    uid: str
    email: str | None = None
    is_guest: bool = False


def _init_firebase(settings: Settings) -> bool:
    global _firebase_initialized
    if _firebase_initialized:
        return True
    try:
        import firebase_admin
        from firebase_admin import credentials

        if not firebase_admin._apps:
            if settings.firebase_credentials_path and os.path.exists(settings.firebase_credentials_path):
                cred = credentials.Certificate(settings.firebase_credentials_path)
                firebase_admin.initialize_app(cred)
            elif settings.firebase_project_id:
                firebase_admin.initialize_app(options={"projectId": settings.firebase_project_id})
            else:
                return False
        _firebase_initialized = True
        return True
    except Exception as exc:
        logger.warning("Firebase Admin initialization skipped: %s", exc)
        return False


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    settings: Settings = Depends(get_settings),
) -> AuthenticatedUser:
    """Verify Firebase ID token or allow explicit local dev guest mode."""
    if creds and creds.credentials:
        if _init_firebase(settings):
            try:
                from firebase_admin import auth

                decoded = auth.verify_id_token(creds.credentials)
                return AuthenticatedUser(
                    uid=decoded["uid"],
                    email=decoded.get("email"),
                    is_guest=False,
                )
            except Exception as exc:
                logger.warning("Invalid Firebase token: %s", exc)
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired authentication token.",
                ) from exc
        if settings.allow_dev_guest:
            return AuthenticatedUser(uid="dev-local-user", email="dev@local", is_guest=True)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service is not configured.",
        )

    if settings.allow_dev_guest:
        return AuthenticatedUser(uid="dev-guest", email="guest@local", is_guest=True)

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication required.",
    )
