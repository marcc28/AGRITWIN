# tests/services/test_content_market_service.py

from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest
from fastapi import HTTPException

from services.content_market_service import ConteMercatService


@pytest.fixture
def db():
    mock_db = AsyncMock()
    mock_db.add = MagicMock()
    return mock_db


@pytest.fixture
def service(db):
    return ConteMercatService(session=db)


@pytest.mark.asyncio
async def test_list_conte_mercat(service, db):
    conte_mercat_1 = MagicMock()
    conte_mercat_2 = MagicMock()

    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = [
        conte_mercat_1,
        conte_mercat_2,
    ]

    db.execute.return_value = result_mock

    result = await service.list_conte_mercat(
        offset=0,
        limit=10,
    )

    assert result == [
        conte_mercat_1,
        conte_mercat_2,
    ]

    db.execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_list_conte_mercat_with_pagination(service, db):
    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = []

    db.execute.return_value = result_mock

    result = await service.list_conte_mercat(
        offset=20,
        limit=5,
    )

    assert result == []

    db.execute.assert_awaited_once()

    query = db.execute.await_args.args[0]

    # Comprovem que el SELECT conté offset i limit
    assert "OFFSET" in str(query).upper()
    assert "LIMIT" in str(query).upper()


@pytest.mark.asyncio
async def test_get_conte_mercat_by_id(service, db):
    conte_mercat = MagicMock()

    result_mock = MagicMock()
    result_mock.scalar_one_or_none.return_value = conte_mercat

    db.execute.return_value = result_mock

    result = await service.get_conte_mercat_by_id(1)

    assert result == conte_mercat

    db.execute.assert_awaited_once()
    result_mock.scalar_one_or_none.assert_called_once()


@pytest.mark.asyncio
async def test_get_conte_mercat_by_id_not_found(service, db):
    result_mock = MagicMock()
    result_mock.scalar_one_or_none.return_value = None

    db.execute.return_value = result_mock

    result = await service.get_conte_mercat_by_id(999)

    assert result is None

    db.execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_get_conte_mercat_by_product(service, db):
    conte_mercat_1 = MagicMock()
    conte_mercat_2 = MagicMock()

    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = [
        conte_mercat_1,
        conte_mercat_2,
    ]

    db.execute.return_value = result_mock

    result = await service.get_conte_mercat_by_product("tomata")

    assert result == [
        conte_mercat_1,
        conte_mercat_2,
    ]

    db.execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_get_conte_mercat_by_product_not_found(service, db):
    result_mock = MagicMock()
    result_mock.scalars.return_value.all.return_value = []

    db.execute.return_value = result_mock

    result = await service.get_conte_mercat_by_product("producte-inexistent")

    assert result == []

    db.execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_create_conte_mercat(service, db):

    # Quan es fa refresh, el model ja queda actualitzat.
    async def refresh(obj):
        # Simulem que la BD assigna un ID
        obj.id = 1

    db.refresh.side_effect = refresh

    result = await service.create_conte_mercat(
        product="Tomata",
        tecnical_name="Solanum lycopersicum",
        price=2.50,
        price_per_kg=2.50,
        left_units=10,
        created_by=None,
    )

    db.add.assert_called_once()

    db.commit.assert_awaited_once()
    db.refresh.assert_awaited_once()

    created_object = db.add.call_args.args[0]

    assert created_object.product == "Tomata"
    assert created_object.tecnical_name == "Solanum lycopersicum"
    assert created_object.price == 2.50
    assert created_object.price_per_kg == 2.50
    assert created_object.left_units == 10

    assert result == created_object


@pytest.mark.asyncio
async def test_create_conte_mercat_with_optional_values(service, db):
    async def refresh(obj):
        obj.id = 1

    db.refresh.side_effect = refresh

    result = await service.create_conte_mercat(
        product="Patata",
        tecnical_name=None,
        price=2.50,
        price_per_kg=None,
        left_units=0,
        created_by=None,
    )

    created_object = db.add.call_args.args[0]

    assert created_object.product == "Patata"
    assert created_object.tecnical_name is None
    assert created_object.price == 2.50
    assert created_object.price_per_kg is None
    assert created_object.left_units == 0

    assert result == created_object

    db.add.assert_called_once()
    db.commit.assert_awaited_once()
    db.refresh.assert_awaited_once()


@pytest.mark.asyncio
async def test_delete_conte_mercat(service, db):
    conte_mercat = MagicMock()

    # Mockegem el mètode del mateix service perquè aquest test
    # només comprovi la lògica de delete.
    service.get_conte_mercat_by_id = AsyncMock(return_value=conte_mercat)

    await service.delete_conte_mercat(1)

    service.get_conte_mercat_by_id.assert_awaited_once_with(1)

    db.delete.assert_awaited_once_with(conte_mercat)
    db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_delete_conte_mercat_not_found(service, db):
    service.get_conte_mercat_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc_info:
        await service.delete_conte_mercat(999)

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Conte mercat not found"

    service.get_conte_mercat_by_id.assert_awaited_once_with(999)

    db.delete.assert_not_awaited()
    db.commit.assert_not_awaited()


@pytest.mark.asyncio
async def test_count_content_market(service, db):
    result_mock = MagicMock()
    result_mock.scalar_one.return_value = 25
    db.execute.return_value = result_mock

    result = await service.count_content_market()

    assert result == 25
    db.execute.assert_awaited_once()
    result_mock.scalar_one.assert_called_once()


@pytest.mark.asyncio
async def test_count_content_market_empty(service, db):
    result_mock = MagicMock()
    result_mock.scalar_one.return_value = 0
    db.execute.return_value = result_mock

    result = await service.count_content_market()

    assert result == 0
    db.execute.assert_awaited_once()


@pytest.mark.asyncio
async def test_update_image_url(service, db):
    from uuid import uuid4

    conte_mercat_id = uuid4()
    conte_mercat = MagicMock()
    conte_mercat.image_urls = []

    service.get_conte_mercat_by_id = AsyncMock(return_value=conte_mercat)

    image_url = "https://example.com/tomata.png"

    result = await service.update_image_url(
        conte_mercat_id=conte_mercat_id,
        image_url=image_url,
    )

    assert result is conte_mercat
    assert result.image_urls == [image_url]

    service.get_conte_mercat_by_id.assert_awaited_once_with(conte_mercat_id)
    db.commit.assert_awaited_once()
    db.refresh.assert_awaited_once_with(conte_mercat)


@pytest.mark.asyncio
async def test_update_image_url_not_found(service, db):
    from uuid import uuid4

    from fastapi import HTTPException

    conte_mercat_id = uuid4()

    service.get_conte_mercat_by_id = AsyncMock(return_value=None)

    with pytest.raises(HTTPException) as exc_info:
        await service.update_image_url(
            conte_mercat_id=conte_mercat_id,
            image_url="https://example.com/tomata.png",
        )

    assert exc_info.value.status_code == 404
    assert exc_info.value.detail == "Conte mercat not found"

    service.get_conte_mercat_by_id.assert_awaited_once_with(conte_mercat_id)
    db.commit.assert_not_awaited()
    db.refresh.assert_not_awaited()


@pytest.mark.asyncio
async def test_get_my_product_by_id_filters_by_owner(service, db):
    result = MagicMock()
    product = MagicMock()
    result.scalar_one_or_none.return_value = product
    db.execute.return_value = result
    product_id = uuid4()
    user_id = uuid4()

    assert await service.get_my_conte_mercat_by_id(product_id, user_id) is product
    statement = db.execute.await_args.args[0]
    assert "conte_mercat.created_by" in str(statement)
    assert product_id in statement.compile().params.values()
    assert user_id in statement.compile().params.values()


@pytest.mark.asyncio
async def test_visibility_filter_hides_other_managers_products(service):
    owner_id = uuid4()
    public_only = str(service._visibility_filter(None))
    with_owner = str(service._visibility_filter(owner_id))

    assert "is_hidden" in public_only
    assert "created_by" not in public_only
    assert "is_hidden" in with_owner
    assert "created_by" in with_owner


@pytest.mark.asyncio
async def test_get_my_market_products_returns_owned_rows(service, db):
    products = [MagicMock(), MagicMock()]
    result = MagicMock()
    result.scalars.return_value.all.return_value = products
    db.execute.return_value = result

    assert await service.get_my_conte_mercat(uuid4()) == products
    query = str(db.execute.await_args.args[0]).lower()
    assert "created_by" in query
    assert "order by" in query


@pytest.mark.asyncio
async def test_update_owned_market_product_sets_fields_and_commits(service, db):
    product = MagicMock()
    result = MagicMock()
    result.scalar_one_or_none.return_value = product
    db.execute.return_value = result

    updated = await service.update_conte_mercat(
        conte_mercat_id=uuid4(),
        user_id=uuid4(),
        changes={"product": "Nova tomata", "is_hidden": True},
    )

    assert updated is product
    assert product.product == "Nova tomata"
    assert product.is_hidden is True
    db.commit.assert_awaited_once()
    db.refresh.assert_awaited_once_with(product)


@pytest.mark.asyncio
async def test_update_market_product_returns_none_when_not_owned(service, db):
    result = MagicMock()
    result.scalar_one_or_none.return_value = None
    db.execute.return_value = result

    assert (
        await service.update_conte_mercat(
            conte_mercat_id=uuid4(), user_id=uuid4(), changes={"product": "New"}
        )
        is None
    )
    db.commit.assert_not_awaited()
    db.refresh.assert_not_awaited()


@pytest.mark.asyncio
async def test_delete_owned_market_product_cleans_basket_and_commits(service, db):
    from db.schema import BasketItem

    product_id = uuid4()
    owner_id = uuid4()
    product = MagicMock()
    result = MagicMock()
    result.scalar_one_or_none.return_value = product
    db.execute.return_value = result

    assert await service.delete_my_conte_mercat(product_id, owner_id) is True
    delete_statement = db.execute.await_args.args[0]
    assert delete_statement.table.name == BasketItem.__tablename__
    db.delete.assert_awaited_once_with(product)
    db.commit.assert_awaited_once()


@pytest.mark.asyncio
async def test_delete_market_product_returns_false_when_not_owned(service, db):
    result = MagicMock()
    result.scalar_one_or_none.return_value = None
    db.execute.return_value = result

    assert await service.delete_my_conte_mercat(uuid4(), uuid4()) is False
    db.delete.assert_not_awaited()
    db.commit.assert_not_awaited()
