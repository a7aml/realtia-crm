import pytest

from app.config import SettingsError, load_settings

VALID = {
    "APP_ENV": "production",
    "AI_SERVICE_TOKEN": "x" * 32,
    "OPENAI_API_KEY": "sk-real",
    "OPENAI_MODEL": "some-model",
}


def test_loads_valid_settings_with_defaults() -> None:
    settings = load_settings(VALID)
    assert settings.openai_timeout_seconds == 25
    assert settings.log_level == "INFO"


def test_refuses_a_short_service_token_without_showing_it() -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({**VALID, "AI_SERVICE_TOKEN": "short-secret"})
    assert "service_token" in str(error.value)
    assert "short-secret" not in str(error.value)


def test_refuses_missing_settings() -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({})
    for name in ("app_env", "openai_api_key", "openai_model", "service_token"):
        assert name in str(error.value)


def test_secrets_stay_out_of_repr() -> None:
    assert "sk-real" not in repr(load_settings(VALID))
