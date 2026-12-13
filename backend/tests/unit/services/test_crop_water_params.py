import pytest

from services.crop_water_params import (
    DEFAULT_PARAMS,
    INITIAL_STAGE_DAYS,
    crop_coefficient,
    find_crop_params,
    normalize,
)


def test_normalize_removes_case_accents_and_extra_spaces():
    assert normalize("  Melón  (Cucumis)  ") == "melon cucumis"
    assert normalize(None) == ""


@pytest.mark.parametrize(
    ("scientific_name", "key"),
    [
        ("Solanum lycopersicum L.", "tomato"),
        ("Solanum tuberosum", "potato"),
        ("Cucumis melo", "melon"),
        ("Citrullus lanatus", "watermelon"),
        ("Prunus dulcis", "almond"),
        ("Prunus persica", "stone_fruit"),
        ("Zea mays L.", "maize"),
    ],
)
def test_scientific_name_wins(scientific_name, key):
    assert find_crop_params("Something else", scientific_name).key == key


@pytest.mark.parametrize(
    ("name", "key"),
    [
        ("Tomate", "tomato"),
        ("Lechuga romana", "lettuce"),
        ("Melón", "melon"),
        ("Sandía", "watermelon"),
        ("Maíz dulce", "maize"),
        ("Blat de moro", "maize"),
        ("Pimiento rojo", "pepper"),
        ("Olivo", "olive"),
    ],
)
def test_common_names_in_several_languages(name, key):
    assert find_crop_params(name).key == key


def test_aliases_are_used_when_the_name_does_not_match():
    assert find_crop_params("Hortaliza", aliases=["Zucchini"]).key == "squash"


def test_whole_words_only():
    # "pea" must not match "peanut", "melon" must not match "watermelon".
    assert find_crop_params("Peanut").is_default
    assert find_crop_params("Watermelon").key == "watermelon"


def test_unknown_crop_gets_generic_values():
    params = find_crop_params("Quinoa andina")
    assert params is DEFAULT_PARAMS
    assert params.is_default


def test_values_are_in_a_physical_range():
    params = find_crop_params("Tomate")
    assert 0 < params.kc_ini < params.kc_mid <= 1.3
    assert 0 < params.root_depth_m <= 2
    assert 0 < params.depletion_fraction < 1


def test_crop_coefficient_by_stage():
    params = find_crop_params("Tomate")
    assert crop_coefficient(params, 0) == params.kc_ini
    assert crop_coefficient(params, INITIAL_STAGE_DAYS - 1) == params.kc_ini
    assert crop_coefficient(params, INITIAL_STAGE_DAYS) == params.kc_mid
    # Unknown planting date or a date in the future: an established crop.
    assert crop_coefficient(params, None) == params.kc_mid
    assert crop_coefficient(params, -3) == params.kc_mid
