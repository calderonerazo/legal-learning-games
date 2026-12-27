#!/usr/bin/env python3
"""Validate an LB Games item bank, and export only the items a teacher approved.

The rules mirror banco/esquema.json and add checks a JSON Schema cannot express:
unique ids across the whole bank, exactly one correct option per case step,
crossword words that match their term, and the answer-length bias (the correct
option being the longest one is a cue an attentive student can exploit).

Usage:
    python herramientas/validar_banco.py banco/banco-muestra.json
    python herramientas/validar_banco.py banco.json --exportar-aprobados banco-aprobado.json

Exit code: 0 if there are no errors (warnings allowed), 1 otherwise.
Standard library only.
"""
import argparse
import json
import re
import sys
import unicodedata

UNIDADES = {"I", "II", "III", "IV", "V"}
REVISION = {"pendiente", "aprobada", "corregir", "descartada"}
OPCIONES_VIGENCIA = ["Vigente", "Derogada o sustituida", "Vigente solo por prórroga transitoria"]
FECHA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
FUNDAMENTO = re.compile(r"(Art|Arts|D\.L\.|Ley|LPI|C\.Com|CPCM)")
COLECCIONES = ("preguntas", "vigencia", "casos", "glosario", "secuencias")


def palabra_esperada(termino):
    """'Matrícula' -> 'MATRICULA'; keeps Ñ, drops spaces and accents."""
    t = unicodedata.normalize("NFC", termino.upper())
    t = t.replace("Ñ", "\0")
    t = "".join(c for c in unicodedata.normalize("NFD", t) if unicodedata.category(c) != "Mn")
    return re.sub(r"[^A-Z\0]", "", t).replace("\0", "Ñ")


class Informe:
    def __init__(self):
        self.errores, self.avisos = [], []

    def error(self, donde, msg):
        self.errores.append(f"{donde}: {msg}")

    def aviso(self, donde, msg):
        self.avisos.append(f"{donde}: {msg}")


def _control(item, donde, inf):
    for campo in ("id", "unidad", "verificado", "revision_docente"):
        if campo not in item:
            inf.error(donde, f"falta '{campo}'")
    if item.get("unidad") not in UNIDADES:
        inf.error(donde, f"unidad inválida {item.get('unidad')!r}")
    if "verificado" in item and not FECHA.match(str(item["verificado"])):
        inf.error(donde, "'verificado' debe ser una fecha AAAA-MM-DD")
    if item.get("revision_docente") not in REVISION:
        inf.error(donde, f"revision_docente inválida {item.get('revision_docente')!r}")


def _fundamento(valor, donde, inf):
    if not isinstance(valor, str) or not valor.strip():
        inf.error(donde, "falta el fundamento legal")
    elif not FUNDAMENTO.search(valor):
        inf.error(donde, f"el fundamento no cita un artículo o decreto: {valor!r}")


def _opcion_mas_larga(opciones, correcta):
    largos = [len(o) for o in opciones]
    return largos[correcta] == max(largos)


def validar(banco):
    inf = Informe()
    if not isinstance(banco, dict):
        inf.error("banco", "debe ser un objeto JSON")
        return inf
    for campo in ("curso", "ciclo", "generado", *COLECCIONES):
        if campo not in banco:
            inf.error("banco", f"falta '{campo}'")
    for c in COLECCIONES:
        if c in banco and not isinstance(banco[c], list):
            inf.error(c, "debe ser una lista")
    vistos = {}

    def registrar(item, donde):
        i = item.get("id")
        if i in vistos:
            inf.error(donde, f"id repetido '{i}' (ya usado en {vistos[i]})")
        elif i is not None:
            vistos[i] = donde

    sesgo, total_mcq = 0, 0
    for n, q in enumerate(banco.get("preguntas") or []):
        donde = f"preguntas[{n}] {q.get('id', '?')}"
        _control(q, donde, inf); registrar(q, donde); _fundamento(q.get("fundamento"), donde, inf)
        ops = q.get("opciones")
        if not (isinstance(ops, list) and len(ops) == 4 and all(isinstance(o, str) and o.strip() for o in ops)):
            inf.error(donde, "debe tener exactamente 4 opciones no vacías")
            continue
        if len(set(ops)) != 4:
            inf.error(donde, "hay opciones repetidas")
        c = q.get("correcta")
        if not isinstance(c, int) or not 0 <= c < 4:
            inf.error(donde, f"'correcta' fuera de rango: {c!r}")
            continue
        if q.get("tipo") not in ("concepto", "articulo", "vigencia"):
            inf.error(donde, f"tipo inválido {q.get('tipo')!r}")
        if not str(q.get("explicacion", "")).strip():
            inf.error(donde, "falta la explicación")
        total_mcq += 1
        if _opcion_mas_larga(ops, c):
            sesgo += 1
            inf.aviso(donde, "la opción correcta es la más larga")

    for n, v in enumerate(banco.get("vigencia") or []):
        donde = f"vigencia[{n}] {v.get('id', '?')}"
        _control(v, donde, inf); registrar(v, donde); _fundamento(v.get("fundamento"), donde, inf)
        if v.get("opciones") != OPCIONES_VIGENCIA:
            inf.error(donde, "las opciones deben ser las tres de vigencia, en ese orden")
        if v.get("correcta") not in (0, 1, 2):
            inf.error(donde, f"'correcta' fuera de rango: {v.get('correcta')!r}")
        if not str(v.get("explicacion", "")).strip():
            inf.error(donde, "falta la explicación")

    for n, caso in enumerate(banco.get("casos") or []):
        donde = f"casos[{n}] {caso.get('id', '?')}"
        _control(caso, donde, inf); registrar(caso, donde)
        pasos = caso.get("pasos") or []
        if not pasos:
            inf.error(donde, "el caso no tiene pasos")
        for k, p in enumerate(pasos):
            dp = f"{donde} paso {k + 1}"
            _fundamento(p.get("fundamento"), dp, inf)
            ops = p.get("opciones") or []
            correctas = sum(1 for o in ops if o.get("ok") is True)
            if len(ops) < 2:
                inf.error(dp, "necesita al menos 2 opciones")
            if correctas != 1:
                inf.error(dp, f"debe haber exactamente 1 opción correcta (hay {correctas})")
            if any(not str(o.get("r", "")).strip() for o in ops):
                inf.error(dp, "cada opción necesita su retroalimentación ('r')")

    for n, g in enumerate(banco.get("glosario") or []):
        donde = f"glosario[{n}] {g.get('id', '?')}"
        _control(g, donde, inf); registrar(g, donde); _fundamento(g.get("fundamento"), donde, inf)
        pal = g.get("palabra", "")
        if not re.fullmatch(r"[A-ZÑ]{3,16}", pal or ""):
            inf.error(donde, f"'palabra' debe ir en mayúsculas, sin tildes ni espacios: {pal!r}")
        elif g.get("termino") and palabra_esperada(g["termino"]) != pal:
            inf.aviso(donde, f"'palabra' {pal} no coincide con el término «{g['termino']}»")
        if not str(g.get("pista", "")).strip():
            inf.error(donde, "falta la pista")

    for n, s in enumerate(banco.get("secuencias") or []):
        donde = f"secuencias[{n}] {s.get('id', '?')}"
        _control(s, donde, inf); registrar(s, donde)
        pasos = s.get("pasos") or []
        if len(pasos) < 2:
            inf.error(donde, "una secuencia necesita al menos 2 pasos")
        for k, p in enumerate(pasos):
            _fundamento(p.get("f"), f"{donde} paso {k + 1}", inf)

    inf.resumen = {
        "items": sum(len(banco.get(c) or []) for c in COLECCIONES),
        "sesgo_longitud": (sesgo, total_mcq),
        "revision": _conteo_revision(banco),
    }
    return inf


def _conteo_revision(banco):
    cuenta = {}
    for c in COLECCIONES:
        for it in banco.get(c) or []:
            r = it.get("revision_docente", "?")
            cuenta[r] = cuenta.get(r, 0) + 1
    return cuenta


def solo_aprobados(banco):
    """Copy of the bank keeping only items marked 'aprobada' by the teacher."""
    salida = {k: v for k, v in banco.items() if k not in COLECCIONES}
    for c in COLECCIONES:
        salida[c] = [it for it in banco.get(c) or [] if it.get("revision_docente") == "aprobada"]
    return salida


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("banco")
    ap.add_argument("--exportar-aprobados", metavar="SALIDA")
    ap.add_argument("--avisos", action="store_true", help="list every warning, not only the count")
    a = ap.parse_args(argv)
    with open(a.banco, encoding="utf-8") as f:
        banco = json.load(f)
    inf = validar(banco)
    r = getattr(inf, "resumen", {})
    print(f"Ítems: {r.get('items', 0)} · revisión docente: {r.get('revision', {})}")
    s, t = r.get("sesgo_longitud", (0, 0))
    if t:
        print(f"Sesgo de longitud: la opción correcta es la más larga en {s} de {t} preguntas ({100 * s / t:.0f} %)")
    for e in inf.errores:
        print("ERROR  " + e)
    if a.avisos:
        for w in inf.avisos:
            print("AVISO  " + w)
    print(f"{len(inf.errores)} errores, {len(inf.avisos)} avisos")
    if a.exportar_aprobados:
        if inf.errores:
            print("No se exporta: corrija primero los errores.")
            return 1
        out = solo_aprobados(banco)
        with open(a.exportar_aprobados, "w", encoding="utf-8") as f:
            json.dump(out, f, ensure_ascii=False, indent=1)
        n = sum(len(out[c]) for c in COLECCIONES)
        print(f"Exportados {n} ítems aprobados a {a.exportar_aprobados}")
    return 1 if inf.errores else 0


if __name__ == "__main__":
    sys.exit(main())
