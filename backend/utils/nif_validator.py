
import re

LETRAS_DNI = "TRWAGMYFPDXBNJZSQVHLCKE"
LETRAS_CIF = "JABCDEFGHI"


def identificar_nif(nif: str) -> str | None:
    nif = nif.upper().replace(" ", "").replace("-", "")

    # 1. DNI
    if re.fullmatch(r"\d{8}[A-Z]", nif):
        numero = int(nif[:8])
        lletra = LETRAS_DNI[numero % 23]

        if nif[-1] == lletra:
            return None

        return "DNI invalid: lletra incorrecta"

    # 2. NIE
    if re.fullmatch(r"[XYZ]\d{7}[A-Z]", nif):
        prefix = {"X": "0", "Y": "1", "Z": "2"}
        numero = int(prefix[nif[0]] + nif[1:8])
        lletra = LETRAS_DNI[numero % 23]

        if nif[-1] == lletra:
            return None

        return "NIE invalid: lletra incorrecta"

    # 3. NIF especial K, L, M
    if re.fullmatch(r"[KLM]\d{7}[A-Z]", nif):
        numero = int(nif[1:8])
        lletra = LETRAS_DNI[numero % 23]

        if nif[-1] == lletra:
            return None

        return "NIF invalid: lletra incorrecta"

    # 4. NIF d'empresa
    if re.fullmatch(r"[ABCDEFGHJNPQRSUVW]\d{7}[A-Z0-9]", nif):
        inicial = nif[0]
        digits = [int(x) for x in nif[1:8]]

        suma = 0

        for i, digit in enumerate(digits):
            if i % 2 == 0:
                doble = digit * 2
                suma += doble // 10 + doble % 10
            else:
                suma += digit

        control = (10 - suma % 10) % 10

        control_lletra = LETRAS_CIF[control]
        control_digit = str(control)

        if inicial in "ABEH":
            valid = nif[-1] == control_digit
        elif inicial in "NPQRSW":
            valid = nif[-1] == control_lletra
        else:
            valid = nif[-1] in (control_digit, control_lletra)

        if valid:
            return None

        return "NIF d'empresa invalid: control incorrecte"

    return "NIF amb format no reconegut"
