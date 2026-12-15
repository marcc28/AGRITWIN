from fastapi import APIRouter, Depends, Header, Response

from api.v1.auth import get_current_user
from api.v1.tasks import check_cron_secret
from db import AsyncSessionLocal, User
from models.notifications import NotificationsSent, PushTokenCreate
from services.notification_service import NotificationService

router = APIRouter(prefix="/notifications", tags=["Notifications"])


async def get_notification_service():
    async with AsyncSessionLocal() as session:
        yield NotificationService(session=session)


@router.put("/push-token", status_code=204)
async def save_push_token(
    body: PushTokenCreate,
    current_user: User = Depends(get_current_user),
    service: NotificationService = Depends(get_notification_service),
) -> Response:
    await service.save_token(current_user.id, body.token)
    return Response(status_code=204)


@router.post("/send", response_model=NotificationsSent)
async def send_notifications(
    x_cron_secret: str = Header(default=""),
    service: NotificationService = Depends(get_notification_service),
) -> NotificationsSent:
    """Called by the GitHub Action after the review of the garden tasks."""
    check_cron_secret(x_cron_secret)
    return NotificationsSent(
        weather_alerts=await service.send_weather_alerts(),
        tasks_today=await service.send_tasks_today(),
    )
