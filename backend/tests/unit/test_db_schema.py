from sqlalchemy import CheckConstraint, ForeignKeyConstraint, Index, UniqueConstraint
from sqlalchemy.dialects import postgresql, sqlite

from db.schema import (
    Base,
    BigIntType,
    Field,
    FieldCrop,
    FieldRecommendation,
    GardenTask,
    JSONType,
    PlantDiagnosisRecord,
    PushToken,
    SocialAuthTicket,
    UsedPasswordResetToken,
    WeatherCache,
)


def test_schema_registers_all_expected_tables():
    assert set(Base.metadata.tables) == {
        "users",
        "user_profile",
        "user_consents",
        "user_auth_providers",
        "social_auth_tickets",
        "anunces",
        "conte_mercat",
        "product_promotions",
        "product_managers",
        "providers",
        "baskets",
        "basket_items",
        "fields",
        "devices",
        "telemetry",
        "weather_cache",
        "crops",
        "zones",
        "zone_crops",
        "field_recommendations",
        "used_password_reset_tokens",
        "garden_tasks",
        "plant_diagnoses",
        "push_tokens",
    }


def test_social_auth_ticket_schema_supports_expiring_one_time_tickets():
    table = SocialAuthTicket.__table__

    assert table.primary_key.columns.keys() == ["ticket"]
    assert table.c.ticket.type.length == 128
    assert table.c.provider.nullable is False
    assert table.c.provider_user_id.nullable is False
    assert table.c.expires_at.nullable is False
    assert table.c.email.nullable is True
    assert table.c.display_name.nullable is True
    assert any(
        isinstance(index, Index)
        and index.name == "idx_social_auth_tickets_expires_at"
        and [column.name for column in index.columns] == ["expires_at"]
        for index in table.indexes
    )


def test_field_constraints_and_cascading_user_foreign_key_are_declared():
    table = Field.__table__
    constraints = {
        constraint.name: str(constraint.sqltext)
        for constraint in table.constraints
        if isinstance(constraint, CheckConstraint)
    }

    assert constraints == {
        "chk_fields_lat": "lat IS NULL OR lat BETWEEN -90 AND 90",
        "chk_fields_lon": "lon IS NULL OR lon BETWEEN -180 AND 180",
        "chk_fields_size": "size_m2 IS NULL OR size_m2 > 0",
    }
    foreign_keys = [
        constraint
        for constraint in table.constraints
        if isinstance(constraint, ForeignKeyConstraint)
    ]
    assert len(foreign_keys) == 1
    assert foreign_keys[0].elements[0].target_fullname == "users.id"
    assert foreign_keys[0].elements[0].ondelete == "CASCADE"
    assert any(index.name == "idx_fields_user_id" for index in table.indexes)


def test_field_crop_and_recommendation_constraints_are_present():
    crop_checks = {
        constraint.name: str(constraint.sqltext)
        for constraint in FieldCrop.__table__.constraints
        if isinstance(constraint, CheckConstraint)
    }
    recommendation_checks = {
        constraint.name: str(constraint.sqltext)
        for constraint in FieldRecommendation.__table__.constraints
        if isinstance(constraint, CheckConstraint)
    }

    assert crop_checks == {
        "chk_field_crop_status": "status IN ('planned', 'planted', 'harvested')",
        "chk_field_crop_dates": (
            "expected_harvest_at IS NULL OR planted_at IS NULL OR expected_harvest_at >= planted_at"
        ),
    }
    assert recommendation_checks == {
        "chk_recommendation_severity": "severity IN ('info', 'low', 'medium', 'high')"
    }


def test_portable_json_and_autoincrement_types_compile_for_supported_databases():
    assert "JSON" in JSONType.compile(dialect=sqlite.dialect()).upper()
    assert "JSONB" in JSONType.compile(dialect=postgresql.dialect()).upper()
    assert BigIntType.compile(dialect=sqlite.dialect()).upper() == "INTEGER"
    assert BigIntType.compile(dialect=postgresql.dialect()).upper() == "BIGINT"


def test_auth_provider_uniqueness_prevents_duplicate_external_accounts():
    table = Base.metadata.tables["user_auth_providers"]
    unique_columns = {
        tuple(column.name for column in constraint.columns)
        for constraint in table.constraints
        if isinstance(constraint, UniqueConstraint)
    }

    assert ("provider", "provider_user_id") in unique_columns


def test_used_password_reset_token_schema():
    table = UsedPasswordResetToken.__table__

    assert table.name == "used_password_reset_tokens"

    assert table.c.id.primary_key
    assert table.c.id.autoincrement is True

    assert table.c.jti.type.length == 36
    assert table.c.jti.nullable is False
    assert table.c.jti.unique is True

    assert table.c.user_id.nullable is False
    assert table.c.user_id.foreign_keys

    foreign_key = next(iter(table.c.user_id.foreign_keys))
    assert foreign_key.target_fullname == "users.id"
    assert foreign_key.ondelete == "CASCADE"

    assert table.c.expires_at.nullable is False
    assert table.c.created_at.nullable is False
    assert table.c.created_at.server_default is not None


def test_garden_tasks_only_allow_known_sources_kinds_and_priorities():
    checks = {
        constraint.name: str(constraint.sqltext)
        for constraint in GardenTask.__table__.constraints
        if isinstance(constraint, CheckConstraint)
    }
    assert "'ai', 'user'" in checks["chk_garden_task_source"]
    assert "'task', 'recommendation'" in checks["chk_garden_task_kind"]
    assert "'high', 'medium', 'low'" in checks["chk_garden_task_priority"]


def test_an_ai_task_or_notice_is_unique_per_garden_kind_key_and_day():
    index = next(
        item for item in GardenTask.__table__.indexes if item.name == "uq_garden_tasks_ai_key_day"
    )
    assert index.unique is True
    assert [column.name for column in index.columns] == [
        "field_id",
        "kind",
        "signature",
        "due_on",
    ]


def test_a_garden_task_is_a_task_by_default_and_a_notice_can_be_seen():
    table = GardenTask.__table__
    assert table.c.kind.nullable is False
    assert table.c.seen_at.nullable is True


def test_a_garden_remembers_when_the_ai_last_reviewed_it():
    assert Field.__table__.c.ai_checked_at.nullable is True


def test_plant_diagnoses_belong_to_a_garden_and_are_deleted_with_it():
    foreign_key = next(iter(PlantDiagnosisRecord.__table__.c.field_id.foreign_keys))
    assert foreign_key.target_fullname == "fields.id"
    assert foreign_key.ondelete == "CASCADE"
    assert PlantDiagnosisRecord.__table__.c.field_id.nullable is False


def test_plant_diagnoses_only_allow_known_care_values():
    checks = {
        constraint.name: str(constraint.sqltext)
        for constraint in PlantDiagnosisRecord.__table__.constraints
        if isinstance(constraint, CheckConstraint)
    }
    assert "'lack', 'ok', 'excess', 'unknown'" in checks["chk_plant_diagnoses_water"]
    assert "'lack', 'ok', 'excess', 'unknown'" in checks["chk_plant_diagnoses_light"]
    assert "'ready', 'not_ready', 'no_fruit', 'unknown'" in checks["chk_plant_diagnoses_harvest"]


def test_plant_diagnoses_keep_the_description_instead_of_the_photo():
    table = PlantDiagnosisRecord.__table__
    assert table.c.photo_description.nullable is True
    assert "image" not in table.c and "photo" not in table.c
    assert table.c.created_at.nullable is False


def test_push_tokens_are_unique_and_removed_with_the_user():
    table = PushToken.__table__

    assert table.c.token.unique is True
    assert table.c.token.nullable is False
    assert table.c.tasks_notified_on.nullable is True
    assert [fk.target_fullname for fk in table.c.user_id.foreign_keys] == ["users.id"]
    assert next(iter(table.c.user_id.foreign_keys)).ondelete == "CASCADE"
    assert any(index.name == "idx_push_tokens_user_id" for index in table.indexes)


def test_weather_cache_remembers_the_alerts_already_sent():
    column = WeatherCache.__table__.c.alert_notified

    assert column.nullable is True
    assert column.type.length == 50
