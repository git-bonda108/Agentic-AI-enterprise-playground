"""Direct sign-in: people request access with their work e-mail and a password, and an admin approves them.

Passwords are stored as PBKDF2-SHA256 hashes with a per-person salt (standard library only). Repeated failures for one
e-mail are slowed down with a short lockout so the shared sign-in endpoint cannot be used to guess passwords.
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque

ITERATIONS = 310_000
MIN_LENGTH = 10
MAX_FAILURES = 8
WINDOW_SECONDS = 15 * 60

_failures: dict[str, deque] = defaultdict(deque)


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), ITERATIONS).hex()
    return f"pbkdf2_sha256${ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str | None) -> bool:
    try:
        algo, iterations, salt, digest = (stored or "").split("$")
    except ValueError:
        return False
    if algo != "pbkdf2_sha256":
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), int(iterations)).hex()
    return hmac.compare_digest(candidate, digest)


def password_problem(password: str) -> str | None:
    if len(password) < MIN_LENGTH:
        return f"Use at least {MIN_LENGTH} characters."
    if password.lower() == password or password.upper() == password or not any(c.isdigit() for c in password):
        return "Mix upper and lower case letters and at least one number."
    return None


def locked(email: str) -> bool:
    q = _failures[email.lower()]
    now = time.monotonic()
    while q and now - q[0] > WINDOW_SECONDS:
        q.popleft()
    return len(q) >= MAX_FAILURES


def record_failure(email: str) -> None:
    _failures[email.lower()].append(time.monotonic())


def clear_failures(email: str) -> None:
    _failures.pop(email.lower(), None)
