from unittest.mock import AsyncMock, MagicMock
from uuid import uuid4

import pytest

from services.product_manager_service import ProductManagerService


@pytest.mark.asyncio
@pytest.mark.parametrize("stored_user_id, expected", [(uuid4(), True), (None, False)])
async def test_is_product_manager_uses_user_membership(stored_user_id, expected):
    session = AsyncMock()
    result = MagicMock()
    result.scalar_one_or_none.return_value = stored_user_id
    session.execute.return_value = result
    service = ProductManagerService(session)
    user_id = uuid4()

    assert await service.is_product_manager(user_id) is expected
    session.execute.assert_awaited_once()
    statement = session.execute.await_args.args[0]
    assert "product_managers" in str(statement)
    assert user_id in statement.compile().params.values()
