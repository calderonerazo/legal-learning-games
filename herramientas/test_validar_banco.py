"""Tests for the bank validator. Run: python -m unittest discover herramientas"""
import copy
import json
import os
import unittest

from validar_banco import palabra_esperada, solo_aprobados, validar

AQUI = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(AQUI, "..", "banco", "banco-muestra.json"), encoding="utf-8") as f:
    MUESTRA = json.load(f)


def banco():
    return copy.deepcopy(MUESTRA)


class TestValidador(unittest.TestCase):
    def test_sample_bank_has_no_errors(self):
        inf = validar(banco())
        self.assertEqual(inf.errores, [])

    def test_sample_bank_covers_every_game(self):
        b = banco()
        self.assertGreaterEqual(len([g for g in b["glosario"] if len(g["palabra"]) <= 11]), 4)  # crossword
        self.assertGreaterEqual(len(b["glosario"]), 4)  # word search, memory
        for c in ("preguntas", "vigencia", "casos", "secuencias"):
            self.assertGreaterEqual(len(b[c]), 1, c)
        self.assertTrue(any(q["tipo"] == "articulo" for q in b["preguntas"]))

    def test_missing_legal_basis_is_an_error(self):
        b = banco(); b["preguntas"][0]["fundamento"] = ""
        self.assertTrue(any("fundamento" in e for e in validar(b).errores))

    def test_whole_body_of_law_is_not_a_legal_basis(self):
        b = banco(); b["glosario"][0]["fundamento"] = "el Código"
        self.assertTrue(any("no cita un artículo" in e for e in validar(b).errores))

    def test_correct_index_out_of_range(self):
        b = banco(); b["preguntas"][0]["correcta"] = 4
        self.assertTrue(any("fuera de rango" in e for e in validar(b).errores))

    def test_duplicate_id_across_collections(self):
        b = banco(); b["glosario"][0]["id"] = b["preguntas"][0]["id"]
        self.assertTrue(any("id repetido" in e for e in validar(b).errores))

    def test_case_step_needs_exactly_one_right_answer(self):
        b = banco()
        for o in b["casos"][0]["pasos"][0]["opciones"]:
            o["ok"] = True
        self.assertTrue(any("exactamente 1 opción correcta" in e for e in validar(b).errores))

    def test_validity_options_are_fixed(self):
        b = banco(); b["vigencia"][0]["opciones"] = ["Sí", "No", "Tal vez"]
        self.assertTrue(any("tres de vigencia" in e for e in validar(b).errores))

    def test_unknown_review_status(self):
        b = banco(); b["secuencias"][0]["revision_docente"] = "ok"
        self.assertTrue(any("revision_docente" in e for e in validar(b).errores))

    def test_longest_answer_is_a_warning_not_an_error(self):
        b = banco(); q = b["preguntas"][0]
        q["opciones"][q["correcta"]] = q["opciones"][q["correcta"]] + " " + "x" * 200
        inf = validar(b)
        self.assertEqual(inf.errores, [])
        self.assertTrue(any("más larga" in w for w in inf.avisos))
        self.assertEqual(inf.resumen["sesgo_longitud"][0], 1)

    def test_crossword_word_matches_term(self):
        self.assertEqual(palabra_esperada("Matrícula"), "MATRICULA")
        self.assertEqual(palabra_esperada("Pagaré"), "PAGARE")
        self.assertEqual(palabra_esperada("Señal"), "SEÑAL")

    def test_export_keeps_only_approved_items(self):
        b = banco()
        b["glosario"][0]["revision_docente"] = "aprobada"
        b["preguntas"][1]["revision_docente"] = "aprobada"
        out = solo_aprobados(b)
        self.assertEqual(len(out["glosario"]), 1)
        self.assertEqual(len(out["preguntas"]), 1)
        self.assertEqual(out["casos"], [])
        self.assertEqual(out["curso"], b["curso"])


if __name__ == "__main__":
    unittest.main()
