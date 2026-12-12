import os
from uuid import UUID

# Set a fallback database URL for CI environments before importing db.database
os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault(
    "LOCAL_DATABASE_URL",
    "postgresql+asyncpg://user:pass@localhost:5432/testdb",
)
# The market routes import the storage service, which reads these settings.
# The photos never reach Supabase: FakeStorage replaces it below.
os.environ.setdefault("SUPABASE_URL", "https://example.supabase.co")
os.environ.setdefault("SUPABASE_SECRET_KEY", "test-secret-key")

import asyncio

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from api.v1 import auth, content_market
from db.schema import Base, ConteMercat, Provider, User

# Full flow of a provider's products (#358, #359, #361):
# route -> service -> database, with a real login token.
# The database is an in-memory SQLite, like in test_weather_flow.py.

MARKET = "/api/v1/conte_mercat"

PROVIDER = UUID("35800000-0000-4000-a000-000000000001")
OTHER_PROVIDER = UUID("35800000-0000-4000-a000-000000000002")
CLIENT = UUID("35800000-0000-4000-a000-000000000003")
CLIENT_PROVIDER = UUID("35800000-0000-4000-a000-000000000004")

PHOTO = {"images": ("tomato.png", b"png-bytes", "image/png")}


def product_form(**overrides):
    """Every required text field of a product, valid unless overridden."""
    data = {
        "product": "Tomata",
        "price": "2.50",
        "price_per_kg": "3.10",
        "left_units": "8",
    }
    data.update(overrides)
    return {key: value for key, value in data.items() if value is not None}


class FakeStorage:
    """Stores the photos in memory instead of Supabase."""

    uploads: list[UUID] = []

    async def upload_product_image(self, file, product_id):
        FakeStorage.uploads.append(product_id)
        return f"products/{product_id}/{file.filename}"

    def get_product_image_url(self, path):
        return f"https://cdn.test/{path}"


async def create_database(engine):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as session:
        for user_id, username, account_type in [
            (PROVIDER, "farm", "provider"),
            (OTHER_PROVIDER, "orchard", "provider"),
            (CLIENT, "buyer", "client"),
            (CLIENT_PROVIDER, "both", "client_provider"),
        ]:
            session.add(
                User(
                    id=user_id,
                    username=username,
                    email=f"{username}@example.com",
                    password_hash="x",
                    account_type=account_type,
                )
            )
        await session.flush()
        # A provider and a client-provider have their business data. The tax id
        # and the business name are required (#353).
        for user_id, tax_id, business_name in [
            (PROVIDER, "12345678Z", "Farm"),
            (OTHER_PROVIDER, "B12345674", "Orchard"),
            (CLIENT_PROVIDER, "87654321X", "Both"),
        ]:
            session.add(Provider(user_id=user_id, tax_id=tax_id, business_name=business_name))
        await session.commit()
    return factory


@pytest.fixture
def flow(monkeypatch):
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    sessions = asyncio.run(create_database(engine))
    # Every route of the flow uses the same test database and fake storage.
    monkeypatch.setattr(auth, "AsyncSessionLocal", sessions)
    monkeypatch.setattr(content_market, "AsyncSessionLocal", sessions)
    monkeypatch.setattr(content_market, "SupabaseService", FakeStorage)
    FakeStorage.uploads = []

    app = FastAPI()
    app.include_router(content_market.router, prefix="/api/v1")

    yield TestClient(app), sessions

    asyncio.run(engine.dispose())


def login(username):
    token = auth.create_access_token({"sub": username})
    return {"Authorization": f"Bearer {token}"}


def stored_product(sessions, product_id):
    """Read the row directly, hidden or not."""

    async def go():
        async with sessions() as session:
            return await session.scalar(
                select(ConteMercat).where(ConteMercat.id == UUID(product_id))
            )

    return asyncio.run(go())


def create(client, username="farm", files=PHOTO, **fields):
    return client.post(MARKET, data=product_form(**fields), files=files, headers=login(username))


def market_ids(client, username=None):
    headers = login(username) if username else {}
    return [item["id"] for item in client.get(MARKET, headers=headers).json()]


def test_a_provider_product_is_stored_with_its_owner_and_appears_in_the_market(flow):
    client, sessions = flow

    response = create(client, description="  Collida ahir  ")

    assert response.status_code == 201
    product = response.json()
    assert product["description"] == "Collida ahir"
    assert product["image_urls"] == [f"https://cdn.test/products/{product['id']}/tomato.png"]
    # The photo is stored under the same id as the product.
    assert FakeStorage.uploads == [UUID(product["id"])]
    assert stored_product(sessions, product["id"]).created_by == PROVIDER

    # The market list is the same for every account type and has no owner data.
    for username in [None, "buyer", "farm", "orchard"]:
        assert market_ids(client, username) == [product["id"]]
    assert client.get(f"{MARKET}/count").json() == {"total": 1}


def test_a_withdrawn_product_disappears_from_the_market_and_its_row_remains(flow):
    client, sessions = flow
    product_id = create(client).json()["id"]

    response = client.delete(f"{MARKET}/{product_id}", headers=login("farm"))

    assert response.status_code == 204
    row = stored_product(sessions, product_id)
    assert row is not None
    assert row.is_hidden is True

    # Absent from the market for every account type, also for its owner...
    for username in [None, "buyer", "farm"]:
        assert market_ids(client, username) == []
    assert client.get(f"{MARKET}/count").json() == {"total": 0}
    assert client.get(f"{MARKET}/search", params={"product": "Tomata"}).json() == []
    assert client.get(f"{MARKET}/{product_id}").status_code == 404

    # ...but still in the provider's own list and edit form.
    mine = client.get(f"{MARKET}/mine", headers=login("farm")).json()
    assert [(item["id"], item["is_hidden"]) for item in mine] == [(product_id, True)]
    own = client.get(f"{MARKET}/mine/{product_id}", headers=login("farm"))
    assert own.status_code == 200
    assert own.json()["is_hidden"] is True


def test_the_provider_edits_their_product_and_the_photo_stays_without_a_new_one(flow):
    client, sessions = flow
    created = create(client, tecnical_name="Solanum lycopersicum").json()

    response = client.patch(
        f"{MARKET}/{created['id']}",
        data={"price": "3.25", "left_units": "0", "tecnical_name": " ", "description": ""},
        headers=login("farm"),
    )

    assert response.status_code == 200
    edited = response.json()
    assert edited["price"] == "3.25"
    assert edited["left_units"] == 0
    # An empty optional text is stored as empty.
    assert edited["tecnical_name"] is None
    assert edited["description"] is None
    assert edited["image_urls"] == created["image_urls"]


def test_another_providers_product_is_rejected_and_left_unchanged(flow):
    client, sessions = flow
    product_id = create(client, username="orchard").json()["id"]
    farm = login("farm")

    for response in [
        client.patch(f"{MARKET}/{product_id}", data={"price": "0.10"}, headers=farm),
        client.delete(f"{MARKET}/{product_id}", headers=farm),
        client.get(f"{MARKET}/mine/{product_id}", headers=farm),
    ]:
        assert response.status_code == 403
        assert response.json() == {"detail": "PRODUCT_NOT_OWNED"}

    row = stored_product(sessions, product_id)
    assert str(row.price) == "2.50"
    assert row.is_hidden is False
    assert client.get(f"{MARKET}/mine", headers=farm).json() == []


def test_a_missing_product_is_not_found(flow):
    client, _ = flow
    missing = "35800000-0000-4000-a000-0000000000ff"

    response = client.delete(f"{MARKET}/{missing}", headers=login("farm"))

    assert response.status_code == 404
    assert response.json() == {"detail": "PRODUCT_NOT_FOUND"}


def test_a_client_cannot_create_edit_or_withdraw_a_product(flow):
    client, sessions = flow
    product_id = create(client).json()["id"]
    buyer = login("buyer")

    assert create(client, username="buyer").status_code == 403
    assert (
        client.patch(f"{MARKET}/{product_id}", data={"price": "1"}, headers=buyer).status_code
        == 403
    )
    assert client.delete(f"{MARKET}/{product_id}", headers=buyer).status_code == 403
    assert client.get(f"{MARKET}/mine", headers=buyer).status_code == 403
    assert market_ids(client) == [product_id]
    assert stored_product(sessions, product_id).is_hidden is False


def test_a_client_provider_creates_edits_and_withdraws_their_own_product(flow):
    client, sessions = flow
    both = login("both")

    created = create(client, username="both")
    assert created.status_code == 201
    product_id = created.json()["id"]
    assert stored_product(sessions, product_id).created_by == CLIENT_PROVIDER

    assert (
        client.patch(f"{MARKET}/{product_id}", data={"left_units": "3"}, headers=both).status_code
        == 200
    )
    assert client.delete(f"{MARKET}/{product_id}", headers=both).status_code == 204
    assert stored_product(sessions, product_id).is_hidden is True

    # The client-provider cannot change a provider's product either.
    provider_product = create(client).json()["id"]
    assert client.delete(f"{MARKET}/{provider_product}", headers=both).status_code == 403


@pytest.mark.parametrize(
    ("fields", "files"),
    [
        ({}, None),  # missing photo
        ({"product": None}, PHOTO),  # missing name
        ({"product": "   "}, PHOTO),  # blank name
        ({"price": "0"}, PHOTO),
        ({"price_per_kg": "0"}, PHOTO),
        ({"price_per_kg": None}, PHOTO),
        ({"left_units": "-1"}, PHOTO),
        ({"left_units": "1.5"}, PHOTO),
        ({"left_units": None}, PHOTO),
    ],
)
def test_an_invalid_product_is_rejected_and_not_stored(flow, fields, files):
    client, _ = flow

    response = create(client, files=files, **fields)

    assert response.status_code == 422
    assert client.get(f"{MARKET}/mine", headers=login("farm")).json() == []
    assert FakeStorage.uploads == []


def test_a_missing_photo_has_its_own_error_code(flow):
    client, _ = flow

    response = create(client, files=None)

    assert response.json() == {"detail": "PRODUCT_PHOTO_REQUIRED"}


def test_the_technical_name_and_the_description_may_be_empty(flow):
    client, sessions = flow

    response = create(client, tecnical_name="", description="   ")

    assert response.status_code == 201
    row = stored_product(sessions, response.json()["id"])
    assert row.tecnical_name is None
    assert row.description is None


@pytest.mark.parametrize(
    "changes",
    [{"price": "0"}, {"price_per_kg": "-2"}, {"left_units": "-1"}, {"product": " "}],
)
def test_an_invalid_edit_is_rejected_and_the_product_is_unchanged(flow, changes):
    client, sessions = flow
    product_id = create(client).json()["id"]

    response = client.patch(f"{MARKET}/{product_id}", data=changes, headers=login("farm"))

    assert response.status_code == 422
    row = stored_product(sessions, product_id)
    assert (row.product, str(row.price), str(row.price_per_kg), row.left_units) == (
        "Tomata",
        "2.50",
        "3.10",
        8,
    )


def test_an_edit_cannot_remove_the_last_photo(flow):
    client, sessions = flow
    created = create(client).json()

    response = client.patch(
        f"{MARKET}/{created['id']}", data={"remove_image": "true"}, headers=login("farm")
    )

    assert response.status_code == 422
    assert response.json() == {"detail": "PRODUCT_PHOTO_REQUIRED"}
    assert stored_product(sessions, created["id"]).image_urls == created["image_urls"]
