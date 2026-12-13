from pydantic import BaseModel, Field

from services.expo_push import PUSH_TOKEN_PATTERN


class PushTokenCreate(BaseModel):
    token: str = Field(max_length=255, pattern=PUSH_TOKEN_PATTERN)


class NotificationsSent(BaseModel):
    weather_alerts: int = Field(description="Weather alert notifications sent")
    tasks_today: int = Field(description="Notifications of the tasks of today sent")
