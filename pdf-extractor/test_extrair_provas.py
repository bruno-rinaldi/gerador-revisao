import unittest
from extrair_provas import COLUNAS_SPEC_006, processar_texto_pdf


SAMPLE_PDF_TEXT = """IPSEMG
Nome Exemplo - 123.456.789-00
Acessar Lista
Questão 1
2027 Residência (Acesso Direto) Não se aplica
MG - Instituto de Previdência dos Servidores do Estado de Minas Gerais - IPSEMG Não se aplica Não se aplica
Não se aplica Público - Estadual Acesso Direto (R1)
Escala de Coma de Glasgow
Escala de Coma de Glasgow
Paciente de 74 anos, após queda há 2 anos no SUS, apresenta abertura ocular à dor. Assinale a alternativa correta. A
A Resposta A.
B Resposta B.
C Resposta C.
D Resposta D.
Essa questão possui comentário do professor no site 4000297207
Questão 2
2026 Residência (Acesso Direto) Não se aplica
MG - Instituto de Previdência dos Servidores do Estado de Minas Gerais - IPSEMG Não se aplica Não se aplica
Não se aplica Público - Estadual Acesso Direto (R1)
Segurança do Paciente
Paciente com estado físico II da ASA é submetido a hernioplastia umbilical sob
raquianestesia em unidade autônoma. Assinale a alternativa correta:
A Alternativa um.
B Alternativa dois.
C Alternativa três.
D Alternativa quatro.
4000297228
Questão 3
2025 Residência (Acesso Direto) Não se aplica
MG - Instituto de Previdência dos Servidores do Estado de Minas Gerais - IPSEMG Não se aplica Não se aplica
Não se aplica Público - Estadual Acesso Direto (R1)
Laringologia
Homem de 65 anos, etilista, com rouquidão há 3 meses. A propedêutica indicada é:
A Ressonância
B Laringoscopia
C Ultrassonografia
D Tomografia
4000033445
Respostas:
1 C 2 B 3 B
2 B 3 B
"""


class TestExtrairProvasSpec006(unittest.TestCase):
    def test_corrige_todos_os_5_bugs_e_cumpre_spec_006(self):
        registros = processar_texto_pdf(SAMPLE_PDF_TEXT, "IPSEMG")
        self.assertEqual(len(registros), 3)

        # Verifica cabeçalho exato da SPEC-006
        for reg in registros:
            self.assertEqual(list(reg.keys()), COLUNAS_SPEC_006)
            # Bug #5: nenhum CPF ou nome de marca d'água em qualquer campo
            self.assertNotIn("123.456.789-00", " ".join(reg.values()))
            self.assertNotIn("Nome Exemplo", " ".join(reg.values()))

        # Questão 1: Bug #2 (não come enunciado com '2 anos' e 'SUS'), Bug #3 (deduplica tag), Bug #4 (remove ' A' solto)
        q1 = registros[0]
        self.assertEqual(q1["id_questao"], "4000297207")
        self.assertEqual(q1["ano"], "2027")
        self.assertEqual(q1["uf"], "MG")
        self.assertEqual(q1["instituicao"], "IPSEMG")
        self.assertEqual(q1["gabarito"], "C")
        self.assertEqual(q1["anulada"], "false")
        self.assertEqual(q1["tags_estrategia"], "Escala de Coma de Glasgow")
        self.assertTrue(q1["trecho_enunciado"].startswith("Paciente de 74 anos"))
        self.assertTrue(q1["trecho_enunciado"].endswith("Assinale a alternativa correta."))

        # Questão 2: Bug #3 (1ª linha do enunciado não vaza para tags_estrategia)
        q2 = registros[1]
        self.assertEqual(q2["tags_estrategia"], "Segurança do Paciente")
        self.assertIn("hernioplastia umbilical sob raquianestesia", q2["trecho_enunciado"])
        self.assertEqual(q2["gabarito"], "B")

        # Questão 3: Bug #1 (bloco Respostas: NÃO vaza na última questão e preenche gabarito deduplicado)
        q3 = registros[2]
        self.assertEqual(q3["gabarito"], "B")
        self.assertNotIn("Respostas:", q3["trecho_enunciado"])
        self.assertNotIn("1 C 2 B", q3["trecho_enunciado"])
        # Colunas de classificação externa vêm prontas e vazias
        self.assertEqual(q3["grande_area"], "")
        self.assertEqual(q3["tema_central"], "")
        self.assertEqual(q3["subtema"], "")

    def test_normaliza_ligaduras_unicode(self):
        texto = (
            "Questão 1\n"
            "2026 Residência (Acesso Direto) Não se aplica\n"
            "SP - USP - USP-SP\n"
            "Fios de Sutura\n"
            "A escolha do \ufb01o\x00 e da in\ufb02amação.\n"
            "A Um\nB Dois\nC Três\nD Quatro\n"
            "4000111222\n"
            "Respostas:\n1 ANULADA\n"
        )
        registros = processar_texto_pdf(texto, "USP-SP")
        self.assertEqual(len(registros), 1)
        self.assertIn("fio e da inflamação", registros[0]["trecho_enunciado"])
        self.assertNotIn("\x00", registros[0]["trecho_enunciado"])
        self.assertEqual(registros[0]["gabarito"], "ANULADA")
        self.assertEqual(registros[0]["anulada"], "true")


if __name__ == "__main__":
    unittest.main()
