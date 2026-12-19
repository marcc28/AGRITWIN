"""Crop water parameters from FAO Irrigation and Drainage Paper 56 (FAO-56).

Each crop has:
- ``kc_ini`` and ``kc_mid``: crop coefficients (FAO-56, Table 12). ``kc_ini`` is used
  in the first days after planting, ``kc_mid`` afterwards.
- ``root_depth_m``: effective rooting depth (FAO-56, Table 22). We use the lower value
  of the range, because garden crops are irrigated and roots stay shallow.
- ``depletion_fraction``: the share of the available soil water the crop can use
  before it is short of water (``p`` in FAO-56, Table 22).

The crops of a garden come from the FAO Crop Calendar catalog, so a crop is matched
by its scientific name first and then by its common names in en, es, ca and it.
A crop that matches nothing gets generic values and is flagged as ``is_default``.
"""

import unicodedata
from dataclasses import dataclass

# Days after planting during which the initial crop coefficient applies.
INITIAL_STAGE_DAYS = 25


@dataclass(frozen=True)
class CropWaterParams:
    key: str
    kc_ini: float
    kc_mid: float
    root_depth_m: float
    depletion_fraction: float
    is_default: bool = False


@dataclass(frozen=True)
class _CropEntry:
    params: CropWaterParams
    scientific_names: tuple[str, ...]
    names: tuple[str, ...]


def _entry(
    key: str,
    kc_ini: float,
    kc_mid: float,
    root_depth_m: float,
    depletion_fraction: float,
    scientific_names: tuple[str, ...],
    names: tuple[str, ...],
) -> _CropEntry:
    return _CropEntry(
        params=CropWaterParams(key, kc_ini, kc_mid, root_depth_m, depletion_fraction),
        scientific_names=scientific_names,
        names=names,
    )


DEFAULT_PARAMS = CropWaterParams(
    key="generic",
    kc_ini=0.5,
    kc_mid=1.0,
    root_depth_m=0.5,
    depletion_fraction=0.5,
    is_default=True,
)

# Values from FAO-56 Tables 12 and 22. Names are matched as whole words.
_CROPS: tuple[_CropEntry, ...] = (
    _entry(
        "tomato",
        0.60,
        1.15,
        0.7,
        0.40,
        ("solanum lycopersicum", "lycopersicon"),
        ("tomato", "tomate", "tomatiga", "tomaquet", "pomodoro"),
    ),
    _entry("potato", 0.50, 1.15, 0.4, 0.35, ("solanum tuberosum",), ("potato", "patata", "papa")),
    _entry(
        "eggplant",
        0.60,
        1.05,
        0.7,
        0.45,
        ("solanum melongena",),
        ("eggplant", "aubergine", "berenjena", "alberginia", "melanzana"),
    ),
    _entry(
        "pepper",
        0.60,
        1.05,
        0.5,
        0.30,
        ("capsicum",),
        ("pepper", "pimiento", "pebrot", "peperone", "chili", "chile"),
    ),
    _entry(
        "lettuce",
        0.70,
        1.00,
        0.3,
        0.30,
        ("lactuca sativa",),
        ("lettuce", "lechuga", "enciam", "lattuga"),
    ),
    _entry(
        "spinach",
        0.70,
        1.00,
        0.3,
        0.20,
        ("spinacia oleracea",),
        ("spinach", "espinaca", "espinac", "spinaci"),
    ),
    _entry("broccoli", 0.70, 1.05, 0.4, 0.45, (), ("broccoli", "brocoli", "broquil", "broccolo")),
    _entry(
        "cabbage",
        0.70,
        1.05,
        0.5,
        0.45,
        ("brassica oleracea",),
        ("cabbage", "col", "repollo", "cavolo", "cauliflower", "coliflor"),
    ),
    _entry(
        "carrot",
        0.70,
        1.05,
        0.5,
        0.35,
        ("daucus carota",),
        ("carrot", "zanahoria", "pastanaga", "carota"),
    ),
    _entry(
        "onion", 0.70, 1.05, 0.3, 0.30, ("allium cepa",), ("onion", "cebolla", "ceba", "cipolla")
    ),
    _entry("garlic", 0.70, 1.00, 0.3, 0.30, ("allium sativum",), ("garlic", "ajo", "aglio")),
    _entry(
        "cucumber",
        0.60,
        1.00,
        0.7,
        0.50,
        ("cucumis sativus",),
        ("cucumber", "pepino", "cogombre", "cetriolo"),
    ),
    _entry(
        "watermelon",
        0.40,
        1.00,
        0.8,
        0.40,
        ("citrullus lanatus",),
        ("watermelon", "sandia", "sindria", "anguria", "cocomero"),
    ),
    _entry("melon", 0.50, 0.85, 0.8, 0.40, ("cucumis melo",), ("melon", "melo", "melone")),
    _entry(
        "squash",
        0.50,
        0.95,
        0.6,
        0.50,
        ("cucurbita",),
        (
            "squash",
            "zucchini",
            "courgette",
            "pumpkin",
            "calabacin",
            "calabaza",
            "carbasso",
            "carbassa",
            "zucchina",
            "zucca",
        ),
    ),
    _entry(
        "strawberry",
        0.40,
        0.85,
        0.2,
        0.20,
        ("fragaria",),
        ("strawberry", "fresa", "maduixa", "fragola"),
    ),
    _entry(
        "bean",
        0.50,
        1.05,
        0.5,
        0.45,
        ("phaseolus",),
        ("bean", "beans", "judia", "frijol", "alubia", "mongeta", "fagiolo", "fagiolino"),
    ),
    _entry(
        "pea",
        0.50,
        1.15,
        0.6,
        0.35,
        ("pisum sativum",),
        ("pea", "peas", "guisante", "pesol", "pisello"),
    ),
    _entry("soybean", 0.40, 1.15, 0.6, 0.50, ("glycine max",), ("soybean", "soya", "soja", "soia")),
    _entry(
        "maize",
        0.30,
        1.20,
        1.0,
        0.55,
        ("zea mays",),
        ("maize", "corn", "maiz", "blat de moro", "mais"),
    ),
    _entry(
        "wheat",
        0.30,
        1.15,
        1.0,
        0.55,
        ("triticum",),
        ("wheat", "trigo", "blat", "grano", "frumento"),
    ),
    _entry(
        "barley", 0.30, 1.15, 1.0, 0.55, ("hordeum vulgare",), ("barley", "cebada", "ordi", "orzo")
    ),
    _entry(
        "sunflower",
        0.35,
        1.10,
        0.8,
        0.45,
        ("helianthus annuus",),
        ("sunflower", "girasol", "gira-sol", "girasole"),
    ),
    _entry(
        "alfalfa",
        0.40,
        0.95,
        1.0,
        0.55,
        ("medicago sativa",),
        ("alfalfa", "lucerne", "alfals", "erba medica"),
    ),
    _entry(
        "olive",
        0.65,
        0.70,
        1.2,
        0.65,
        ("olea europaea",),
        ("olive", "olivo", "aceituna", "olivera", "oliva"),
    ),
    _entry(
        "grape",
        0.30,
        0.70,
        1.0,
        0.45,
        ("vitis",),
        ("grape", "grapevine", "vid", "uva", "vinya", "raim", "vite"),
    ),
    _entry(
        "citrus",
        0.70,
        0.65,
        1.2,
        0.50,
        ("citrus",),
        (
            "citrus",
            "orange",
            "lemon",
            "mandarin",
            "naranjo",
            "naranja",
            "limonero",
            "limon",
            "taronger",
            "taronja",
            "llimoner",
            "llimona",
            "arancio",
            "limone",
            "agrumi",
        ),
    ),
    _entry(
        "apple",
        0.45,
        0.95,
        1.0,
        0.50,
        ("malus",),
        ("apple", "manzano", "manzana", "pomera", "poma", "mela"),
    ),
    _entry(
        "almond",
        0.40,
        0.90,
        1.0,
        0.40,
        ("prunus dulcis", "prunus amygdalus"),
        ("almond", "almendro", "almendra", "ametller", "ametlla", "mandorlo"),
    ),
    _entry(
        "stone_fruit",
        0.45,
        0.90,
        1.0,
        0.50,
        ("prunus persica", "prunus armeniaca", "prunus avium", "prunus domestica"),
        (
            "peach",
            "apricot",
            "cherry",
            "plum",
            "melocotonero",
            "melocoton",
            "albaricoque",
            "cerezo",
            "cereza",
            "ciruelo",
            "presseguer",
            "pressec",
            "albercoc",
            "cirerer",
            "pesco",
            "albicocca",
            "ciliegio",
            "susino",
        ),
    ),
)


def normalize(value: str | None) -> str:
    """Lower case, no accents, single spaces."""
    if not value:
        return ""
    folded = unicodedata.normalize("NFKD", value.casefold())
    plain = "".join(c for c in folded if not unicodedata.combining(c))
    return " ".join(plain.replace(",", " ").replace("(", " ").replace(")", " ").split())


def _contains_words(text: str, words: str) -> bool:
    """True when ``words`` appears in ``text`` as whole words."""
    return f" {words} " in f" {text} "


def _by_scientific_name(scientific_name: str) -> CropWaterParams | None:
    best: tuple[int, CropWaterParams] | None = None
    for crop in _CROPS:
        for name in crop.scientific_names:
            if scientific_name == name or scientific_name.startswith(f"{name} "):
                if best is None or len(name) > best[0]:
                    best = (len(name), crop.params)
    return best[1] if best else None


def _by_common_name(names: list[str]) -> CropWaterParams | None:
    for crop in _CROPS:
        for text in names:
            if any(_contains_words(text, name) for name in crop.names):
                return crop.params
    return None


def find_crop_params(
    name: str | None,
    scientific_name: str | None = None,
    aliases: list[str] | tuple[str, ...] | None = None,
) -> CropWaterParams:
    """Return the FAO-56 parameters of a crop, or the generic ones if it is unknown."""
    scientific = normalize(scientific_name)
    if scientific:
        found = _by_scientific_name(scientific)
        if found is not None:
            return found
    texts = [normalize(value) for value in [name, *(aliases or [])]]
    found = _by_common_name([text for text in texts if text])
    return found or DEFAULT_PARAMS


def crop_coefficient(params: CropWaterParams, days_since_planting: int | None) -> float:
    """Kc for one day: the initial value in the first days, the mid-season value later.

    When the planting date is unknown the crop is assumed to be established.
    """
    if days_since_planting is not None and 0 <= days_since_planting < INITIAL_STAGE_DAYS:
        return params.kc_ini
    return params.kc_mid
