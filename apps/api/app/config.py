from pathlib import Path

from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

API_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = API_DIR.parent.parent

# Provider keys may live in the repo root .env, apps/api/.env, or the shell environment.
load_dotenv(REPO_ROOT / ".env", override=False)
load_dotenv(API_DIR / ".env", override=False)


class Settings(BaseSettings):
    """Runtime configuration, read from environment or .env."""

    model_config = SettingsConfigDict(env_prefix="PLAYGROUND_", env_file=".env", extra="ignore")

    app_name: str = "Enterprise AI Playground"
    environment: str = "local"
    database_url: str = f"sqlite:///{API_DIR / 'playground.db'}"
    redis_url: str = "redis://localhost:6379/0"
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:3100", "http://localhost:3101"]
    # Shared secret between the web app's route handlers and this API.
    internal_key: str = "local-internal-key"
    # Deterministic fake provider for tests and offline demos.
    fake_llm: bool = False
    # Organization allowances shown on the console until budgets land in Batch 2.
    org_credits_usd: float = 2500.0
    org_monthly_cap_usd: float = 5000.0
    default_user_cap_usd: float = 25.0
    # LangGraph checkpoint database; empty means apps/api/checkpoints.db
    checkpoint_path: str = ""
    # Azure Container Apps dynamic sessions pool endpoint; empty means the local development sandbox.
    sandbox_endpoint: str = ""
    # Where the sandbox reaches this API from (notebooks call back into the playground).
    self_url: str = "http://localhost:8000"
    # Extra local directories the repository mapper may read, comma separated. The repo root is always allowed.
    repo_roots: str = ""
    # Background canary scheduler (one tick per minute). Tests drive ticks explicitly instead.
    canary_scheduler: bool = True
    # Requests per minute per caller before the API answers 429. 0 disables the limit.
    rate_limit_per_minute: int = 240
    # Fernet key (urlsafe base64, 32 bytes) for personal provider keys at rest. Empty derives one from the internal key locally only.
    key_encryption_key: str = ""
    # Sign-in approvals: new single sign-on accounts wait as "pending" until an administrator approves them.
    approval_required: bool = False
    # Who receives access requests by e-mail (comma separated). These addresses are approved automatically.
    approval_email: str = ""
    # Further addresses or @domains approved without a request, comma separated (for example "@wns.com").
    approval_auto: str = ""
    # The web app's public address, used for the links in e-mails.
    public_url: str = "http://localhost:3000"
    # Outgoing mail. Gmail: host smtp.gmail.com, port 587, the Gmail address as user and an app password.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    # Evaluation (trial) controls. These are the starting values; admins change them at runtime under Admin -> Settings.
    trial_ends_at: str = ""  # YYYY-MM-DD, last day of access (UTC); empty means no end date
    trial_licensee: str = ""  # shown in the banner, e.g. "WNS"
    trial_contact: str = ""  # who people contact when the evaluation is paused or ended
    evaluation_mode: bool = False  # hide project, script and flow downloads from everyone except admins


settings = Settings()
