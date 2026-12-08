import pytest

from utils.nif_validator import LETRAS_CIF, identificar_nif


@pytest.mark.parametrize(
    ("nif", "expected"),
    [
        ("12345678Z", None),
        ("12345678A", "DNI invalid: lletra incorrecta"),
        (" 12345678-z ", None),
        ("X0000000T", None),
        ("X0000000A", "NIE invalid: lletra incorrecta"),
        ("Y0000001S", None),
        ("Z0000002F", None),
        ("K0000000T", None),
        ("L0000001R", None),
        ("M0000002W", None),
        ("K0000000A", "NIF invalid: lletra incorrecta"),
        ("1234", "NIF amb format no reconegut"),
        ("I00000000", "NIF amb format no reconegut"),
    ],
)
def test_personal_nif_formats(nif: str, expected: str | None) -> None:
    assert identificar_nif(nif) == expected


def _company_nif(prefix: str, digits: str = "0000000") -> str:
    total = sum(
        int(value) if index % 2 else (int(value) * 2 // 10 + int(value) * 2 % 10)
        for index, value in enumerate(digits)
    )
    control = (10 - total % 10) % 10
    if prefix in "ABEH":
        ending = str(control)
    elif prefix in "NPQRSW":
        ending = LETRAS_CIF[control]
    else:
        ending = str(control)
    return prefix + digits + ending


@pytest.mark.parametrize(
    ("prefix", "digits"),
    [
        ("A", "0000000"),
        ("B", "1234567"),
        ("E", "7654321"),
        ("H", "0012345"),
        ("N", "0000000"),
        ("P", "1234567"),
        ("Q", "7654321"),
        ("R", "0012345"),
        ("S", "1010101"),
        ("W", "9999999"),
        ("C", "0000000"),
        ("J", "1234567"),
        ("U", "7654321"),
    ],
)
def test_company_nif_valid_control(prefix: str, digits: str) -> None:
    assert identificar_nif(_company_nif(prefix, digits)) is None


@pytest.mark.parametrize(
    "prefix",
    ["A", "B", "E", "H", "N", "P", "Q", "R", "S", "W", "C", "J", "U"],
)
def test_company_nif_rejects_wrong_control(prefix: str) -> None:
    valid = _company_nif(prefix)
    wrong = valid[:-1] + ("1" if valid[-1] != "1" else "2")
    assert identificar_nif(wrong) == "NIF d'empresa invalid: control incorrecte"


def test_company_nif_accepts_letter_control_when_either_form_is_allowed() -> None:
    assert identificar_nif("C0000000J") is None


def test_company_nif_rejects_letter_control_for_digit_only_prefix() -> None:
    assert identificar_nif("A0000000J") == "NIF d'empresa invalid: control incorrecte"


def test_company_nif_rejects_digit_control_for_letter_only_prefix() -> None:
    assert identificar_nif("N00000000") == "NIF d'empresa invalid: control incorrecte"
