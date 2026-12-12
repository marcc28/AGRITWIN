import importlib


def test_main_registers_market_routes_and_lambda_handler(monkeypatch):
    monkeypatch.setenv("PYTHON_DOTENV_DISABLED", "1")
    monkeypatch.setenv("SECRET_KEY", "test-secret-with-more-than-32-characters")
    monkeypatch.setenv("DATABASE_URL", "sqlite+aiosqlite:///:memory:")
    monkeypatch.setenv("ENVIRONMENT", "test")

    main = importlib.import_module("main")
    main = importlib.reload(main)

    paths = set(main.app.openapi()["paths"])
    assert "/ping" in paths
    assert "/api/v1/conte_mercat/manager/status" in paths
    assert "/api/v1/market/is-product-manager" in paths
    assert main.handler is not None
