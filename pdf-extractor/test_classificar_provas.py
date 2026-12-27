import csv
import os
import tempfile
import unittest

from extrair_provas import COLUNAS_SPEC_006
from classificar_provas import (
    carregar_catalogo_spec009,
    classificar_csv_arquivo,
    classificar_registro,
    normalizar_instituicao_arquivo,
)


CATALOGO_SAMPLE_CSV = """codigo;grande_area;especialidade;tema_central;subtema_principal;subtema_secundario;nivel_complexidade;ordem_pedagogica;aliases;ativo
gastroenterologia-pancreatite-aguda-e-cronica;Clínica Médica;Gastroenterologia;GASTROENTEROLOGIA;Pancreatite Aguda e Crônica;;1;39;Pancreatites;true
doencas-relacionadas-a-gestacao-sindromes-hipertensivas-da-gestacao;Ginecologia e Obstetrícia;Obstetrícia;DOENÇAS RELACIONADAS À GESTAÇÃO;Síndromes Hipertensivas da Gestação;;1;26;Pré-eclâmpsia|Eclâmpsia|HELLP;true
trauma-avaliacao-inicial-do-trauma-vias-areas-e-trauma-toracico;Cirurgia;Cirurgia;TRAUMA;Avaliação Inicial do Trauma, Vias Areas e Trauma Torácico;;1;29;ATLS|Pneumotórax|Glasgow;true
sus-principios-e-diretrizes-do-sus;Medicina Preventiva;Preventiva;SUS;Principios e Diretrizes do SUS;;1;24;Lei 8080|Lei 8142;true
pneumopediatria-asma-em-pediatria;Pediatria;Pediatria;PNEUMOPEDIATRIA;Asma em Pediatria;;1;16;Crise Asmática Pediátrica;true
tema-legado-inativo;Outros;Outros;LEGADO;Subtema Inativo;;3;999;Inativo;false
"""


class TestClassificarProvasSpec009(unittest.TestCase):
    def setUp(self):
        self.tmpdir = tempfile.TemporaryDirectory()
        self.catalogo_path = os.path.join(self.tmpdir.name, "catalogo.csv")
        with open(self.catalogo_path, "w", encoding="utf-8-sig", newline="") as f:
            f.write(CATALOGO_SAMPLE_CSV)
        self.catalogo = carregar_catalogo_spec009(self.catalogo_path)

    def tearDown(self):
        self.tmpdir.cleanup()

    def test_carrega_apenas_itens_ativos_do_catalogo_spec009(self):
        self.assertEqual(len(self.catalogo), 5)
        codigos = {item["codigo"] for item in self.catalogo}
        self.assertNotIn("tema-legado-inativo", codigos)

    def test_classifica_questoes_usando_tags_aliases_e_enunciado(self):
        q_pancreatite = {
            "questao_num": "1",
            "ano": "2026",
            "instituicao": "IPSEMG",
            "tags_estrategia": "Pancreatite Aguda | Critérios de Ranson",
            "trecho_enunciado": "Homem de 52 anos com dor abdominal em faixa e amilase elevada.",
        }
        res_p = classificar_registro(q_pancreatite, self.catalogo)
        self.assertEqual(res_p["grande_area"], "Clínica Médica")
        self.assertEqual(res_p["especialidade"], "Gastroenterologia")
        self.assertEqual(res_p["tema_central"], "GASTROENTEROLOGIA")
        self.assertEqual(res_p["subtema"], "Pancreatite Aguda e Crônica")

        q_go = {
            "questao_num": "2",
            "ano": "2026",
            "instituicao": "PSU-MG",
            "tags_estrategia": "Obstetrícia | Pré-eclâmpsia",
            "trecho_enunciado": "Gestante de 34 semanas com PA 160x110 mmHg e proteinúria.",
        }
        res_go = classificar_registro(q_go, self.catalogo)
        self.assertEqual(res_go["grande_area"], "Ginecologia e Obstetrícia")
        self.assertEqual(res_go["subtema"], "Síndromes Hipertensivas da Gestação")

        q_sus = {
            "questao_num": "3",
            "ano": "2025",
            "instituicao": "ENARE",
            "tags_estrategia": "Lei 8080",
            "trecho_enunciado": "Sobre a universalidade, integralidade e equidade no SUS.",
        }
        res_sus = classificar_registro(q_sus, self.catalogo)
        self.assertEqual(res_sus["grande_area"], "Medicina Preventiva")
        self.assertEqual(res_sus["subtema"], "Principios e Diretrizes do SUS")

    def test_deixa_pendente_quando_nao_ha_evidencia_suficiente(self):
        q_vaga = {
            "questao_num": "99",
            "ano": "2026",
            "instituicao": "IPSEMG",
            "tags_estrategia": "",
            "trecho_enunciado": "Assinale a alternativa correta segundo o caso.",
        }
        res = classificar_registro(q_vaga, self.catalogo)
        self.assertEqual(res["subtema"], "")
        self.assertEqual(res["tema_central"], "")

    def test_normaliza_nome_instituicao_do_arquivo(self):
        self.assertEqual(normalizar_instituicao_arquivo("2026-12-27_sus sp.csv"), "SUS-SP")
        self.assertEqual(normalizar_instituicao_arquivo("usp rp.csv"), "USP-RP")
        self.assertEqual(normalizar_instituicao_arquivo("psu.csv"), "PSU-MG")
        self.assertEqual(normalizar_instituicao_arquivo("einstein.csv"), "EINSTEIN")

    def test_converte_csv_legado_para_spec006_preservando_classificacao_manual(self):
        entrada_csv = os.path.join(self.tmpdir.name, "sus sp.csv")
        saida_csv = os.path.join(self.tmpdir.name, "2026-12-27_sus_sp_classificado.csv")

        with open(entrada_csv, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.writer(f, delimiter=";")
            writer.writerow(["questao", "ano", "id_questao", "tags_estrategia", "trecho_enunciado"])
            writer.writerow([
                "1",
                "2026",
                "4000123456",
                "ATLS | Escala de Coma de Glasgow",
                "Paciente vítima de colisão automobilística com pneumotórax hipertensivo.",
            ])
            writer.writerow([
                "2",
                "2026",
                "4000123457",
                "Asma em Pediatria",
                "Criança de 6 anos com sibilância recorrente e dispneia.",
            ])

        resumo = classificar_csv_arquivo(
            entrada_csv,
            saida_csv,
            self.catalogo,
        )
        self.assertEqual(resumo["total"], 2)
        self.assertEqual(resumo["classificadas"], 2)
        self.assertEqual(resumo["pendentes"], 0)

        with open(saida_csv, "r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f, delimiter=";")
            self.assertEqual(reader.fieldnames, COLUNAS_SPEC_006)
            rows = list(reader)
            self.assertEqual(len(rows), 2)
            self.assertEqual(rows[0]["questao_num"], "1")
            self.assertEqual(rows[0]["instituicao"], "SUS-SP")
            self.assertEqual(rows[0]["grande_area"], "Cirurgia")
            self.assertEqual(
                rows[0]["subtema"],
                "Avaliação Inicial do Trauma, Vias Areas e Trauma Torácico",
            )
            self.assertEqual(rows[1]["grande_area"], "Pediatria")
            self.assertEqual(rows[1]["subtema"], "Asma em Pediatria")

    def test_suporta_catalogo_json_e_preserva_classificacao_manual(self):
        json_path = os.path.join(self.tmpdir.name, "catalogo.json")
        with open(json_path, "w", encoding="utf-8") as f:
            f.write(
                '{"itens": [{"codigo": "sus-principios", "grande_area": "Medicina Preventiva", '
                '"especialidade": "Preventiva", "tema_central": "SUS 1", '
                '"subtema_principal": "Principios e Diretrizes do SUS", '
                '"aliases": ["Lei 8080"], "ativo": true}]}'
            )

        cat_json = carregar_catalogo_spec009(json_path)
        self.assertEqual(len(cat_json), 1)
        self.assertEqual(cat_json[0]["tema_central"], "SUS")

        entrada_csv = os.path.join(self.tmpdir.name, "ipsemg.csv")
        saida_csv = os.path.join(self.tmpdir.name, "ipsemg_cls.csv")
        with open(entrada_csv, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=COLUNAS_SPEC_006, delimiter=";")
            writer.writeheader()
            writer.writerow({
                "questao_num": "1",
                "id_questao": "4000999999",
                "ano": "2026",
                "uf": "MG",
                "instituicao": "IPSEMG",
                "modalidade": "",
                "esfera": "",
                "nivel": "",
                "gabarito": "A",
                "anulada": "false",
                "tags_estrategia": "Lei 8080",
                "trecho_enunciado": "Sobre diretrizes do SUS.",
                "grande_area": "Cirurgia",
                "especialidade": "Cirurgia",
                "tema_central": "MANUAL",
                "subtema": "Classificação Manual",
            })

        res_preservado = classificar_csv_arquivo(entrada_csv, saida_csv, cat_json, sobrescrever=False)
        self.assertEqual(res_preservado["preservadas"], 1)
        with open(saida_csv, "r", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f, delimiter=";"))
            self.assertEqual(rows[0]["subtema"], "Classificação Manual")

        res_sobrescrito = classificar_csv_arquivo(entrada_csv, saida_csv, cat_json, sobrescrever=True)
        self.assertEqual(res_sobrescrito["preservadas"], 0)
        with open(saida_csv, "r", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f, delimiter=";"))
            self.assertEqual(rows[0]["subtema"], "Principios e Diretrizes do SUS")

    def test_resgata_pendente_usando_enunciado_completo_e_alternativas_do_pdf(self):
        entrada_csv = os.path.join(self.tmpdir.name, "unicamp.csv")
        saida_csv = os.path.join(self.tmpdir.name, "unicamp_cls.csv")

        with open(entrada_csv, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=COLUNAS_SPEC_006, delimiter=";")
            writer.writeheader()
            writer.writerow({
                "questao_num": "7",
                "id_questao": "4000888777",
                "ano": "2026",
                "uf": "SP",
                "instituicao": "UNICAMP",
                "modalidade": "",
                "esfera": "",
                "nivel": "",
                "gabarito": "B",
                "anulada": "false",
                "tags_estrategia": "Tratamento",
                "trecho_enunciado": "Assinale a alternativa correta para a conduta inicial.",
                "grande_area": "",
                "especialidade": "",
                "tema_central": "",
                "subtema": "",
            })

        # Sem texto completo do PDF fica pendente
        res_sem_pdf = classificar_csv_arquivo(entrada_csv, saida_csv, self.catalogo)
        self.assertEqual(res_sem_pdf["pendentes"], 1)

        # Com enunciado completo + alternativas do PDF é classificada segundo SPEC-009
        blocos_pdf = {
            "7": (
                "Gestante de 32 semanas apresenta pressão arterial de 170x110 mmHg, "
                "plaquetopenia e elevação de transaminases (síndrome HELLP).\n"
                "A) Observação ambulatorial.\n"
                "B) Sulfato de magnésio para profilaxia de eclâmpsia e estabilização.\n"
                "C) Apenas dieta hipossódica.\n"
                "D) Alta hospitalar."
            )
        }
        res_com_pdf = classificar_csv_arquivo(
            entrada_csv,
            saida_csv,
            self.catalogo,
            blocos_pdf_completos=blocos_pdf,
        )
        self.assertEqual(res_com_pdf["classificadas"], 1)
        self.assertEqual(res_com_pdf["pendentes"], 0)
        with open(saida_csv, "r", encoding="utf-8-sig", newline="") as f:
            rows = list(csv.DictReader(f, delimiter=";"))
            self.assertEqual(rows[0]["grande_area"], "Ginecologia e Obstetrícia")
            self.assertEqual(rows[0]["subtema"], "Síndromes Hipertensivas da Gestação")


if __name__ == "__main__":
    unittest.main()
