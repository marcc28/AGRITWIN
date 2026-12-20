from collections import defaultdict, deque

import pytest
from fastapi import HTTPException

from services import rate_limit


@pytest.mark.asyncio
async def test_capacity_is_bounded_and_expired_buckets_are_reclaimed(monkeypatch):
    clock = [100.0]
    monkeypatch.setattr(rate_limit.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(rate_limit, "_requests", defaultdict(deque))
    monkeypatch.setattr(rate_limit, "_expires", {})
    monkeypatch.setattr(rate_limit, "_next_sweep", 0.0)
    monkeypatch.setattr(rate_limit, "_MAX_BUCKETS", 2)

    async def admit(identity):
        await rate_limit._enforce_limit(
            scope="test", identity=identity, env_name="TEST_LIMIT", default="2/second"
        )

    await admit("a")
    await admit("b")
    with pytest.raises(HTTPException) as error:
        await admit("c")
    assert error.value.status_code == 429
    await admit("a")
    clock[0] += 61
    await admit("c")
    assert list(rate_limit._requests) == [("test", "c")]
