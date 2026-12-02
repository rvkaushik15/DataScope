
"""
Django settings for the DataScope project.

Backend:
    Django 5.2
    Django REST Framework
    SQLite

Frontend:
    React
    TypeScript
    Vite
"""

import os
from pathlib import Path


# ==========================================
# BASE DIRECTORY
# ==========================================

BASE_DIR = Path(__file__).resolve().parent.parent


# ==========================================
# SECURITY CONFIGURATION
# ==========================================

DEBUG = (
    os.environ.get("DJANGO_DEBUG", "True").lower()
    == "true"
)


# Read the secret key from environment variables.

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY")


# Development-only fallback.
# Never use this fallback in production.

if not SECRET_KEY:

    if not DEBUG:

        raise RuntimeError(
            "DJANGO_SECRET_KEY must be configured "
            "when DEBUG is False."
        )

    SECRET_KEY = (
        "django-insecure-"
        "datascope-local-development-only"
    )


# Allowed backend hosts.

ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get(
        "DJANGO_ALLOWED_HOSTS",
        "localhost,127.0.0.1"
    ).split(",")
    if host.strip()
]


# ==========================================
# APPLICATION DEFINITION
# ==========================================

INSTALLED_APPS = [

    # Django built-in applications

    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    # Third-party applications

    "rest_framework",
    "corsheaders",

    # DataScope applications

    "analytics",

]


# ==========================================
# MIDDLEWARE
# ==========================================

MIDDLEWARE = [

    "django.middleware.security.SecurityMiddleware",

    # CORS middleware must appear before
    # CommonMiddleware.

    "corsheaders.middleware.CorsMiddleware",

    "django.contrib.sessions.middleware.SessionMiddleware",

    "django.middleware.common.CommonMiddleware",

    "django.middleware.csrf.CsrfViewMiddleware",

    "django.contrib.auth.middleware.AuthenticationMiddleware",

    "django.contrib.messages.middleware.MessageMiddleware",

    "django.middleware.clickjacking.XFrameOptionsMiddleware",

]


# ==========================================
# URL CONFIGURATION
# ==========================================

ROOT_URLCONF = "config.urls"


# ==========================================
# TEMPLATE CONFIGURATION
# ==========================================

TEMPLATES = [
    {
        "BACKEND": (
            "django.template.backends.django.DjangoTemplates"
        ),

        "DIRS": [],

        "APP_DIRS": True,

        "OPTIONS": {
            "context_processors": [

                "django.template.context_processors.request",

                "django.contrib.auth.context_processors.auth",

                "django.contrib.messages.context_processors.messages",

            ],
        },
    },
]


# ==========================================
# WSGI AND ASGI CONFIGURATION
# ==========================================

WSGI_APPLICATION = "config.wsgi.application"

ASGI_APPLICATION = "config.asgi.application"


# ==========================================
# DATABASE CONFIGURATION
# ==========================================

DATABASES = {
    "default": {

        "ENGINE": "django.db.backends.sqlite3",

        "NAME": BASE_DIR / "db.sqlite3",

    }
}


# ==========================================
# PASSWORD VALIDATION
# ==========================================

AUTH_PASSWORD_VALIDATORS = [

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "UserAttributeSimilarityValidator"
        ),
    },

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "MinimumLengthValidator"
        ),
    },

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "CommonPasswordValidator"
        ),
    },

    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "NumericPasswordValidator"
        ),
    },

]


# ==========================================
# INTERNATIONALIZATION
# ==========================================

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True


# ==========================================
# STATIC FILES
# ==========================================

STATIC_URL = "/static/"

STATIC_ROOT = BASE_DIR / "staticfiles"


# ==========================================
# DEFAULT PRIMARY KEY
# ==========================================

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# ==========================================
# CORS CONFIGURATION
# ==========================================

# Only allow explicitly trusted frontend origins.

CORS_ALLOW_ALL_ORIGINS = False

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "DJANGO_CORS_ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173"
    ).split(",")
    if origin.strip()
]


# ==========================================
# FILE UPLOAD CONFIGURATION
# ==========================================

# Maximum non-file request data held in memory.
# This does not enforce the actual CSV file size.

DATA_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024


# Uploaded files exceeding 2.5 MiB are normally
# streamed to temporary disk storage.

FILE_UPLOAD_MAX_MEMORY_SIZE = int(
    2.5 * 1024 * 1024
)


# The actual 5 MiB CSV upload limit is enforced
# separately inside analytics/views.py.


# ==========================================
# GENERAL SECURITY SETTINGS
# ==========================================

SECURE_CONTENT_TYPE_NOSNIFF = True

X_FRAME_OPTIONS = "DENY"

SESSION_COOKIE_HTTPONLY = True

SESSION_COOKIE_SAMESITE = "Lax"

CSRF_COOKIE_SAMESITE = "Lax"


# ==========================================
# PRODUCTION SECURITY SETTINGS
# ==========================================

# These settings remain disabled during local
# HTTP development.
#
# Production deployment requires HTTPS and
# additional infrastructure configuration.

if not DEBUG:

    SECURE_SSL_REDIRECT = True

    SESSION_COOKIE_SECURE = True

    CSRF_COOKIE_SECURE = True

    SECURE_HSTS_SECONDS = 3600

    SECURE_HSTS_INCLUDE_SUBDOMAINS = False

    SECURE_HSTS_PRELOAD = False


# ==========================================
# LOGGING CONFIGURATION
# ==========================================

LOGGING = {

    "version": 1,

    "disable_existing_loggers": False,

    "formatters": {

        "standard": {

            "format": (
                "{levelname} {asctime} "
                "{name}: {message}"
            ),

            "style": "{",

        },

    },

    "handlers": {

        "console": {

            "class": "logging.StreamHandler",

            "formatter": "standard",

        },

    },

    "loggers": {

        "analytics": {

            "handlers": ["console"],

            "level": "INFO",

            "propagate": False,

        },

    },

}
