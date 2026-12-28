import { describe, expect, it } from "vitest";
import {
  gerarCsvRegrasBolsoPessoais,
  gerarCsvRespostasPessoais,
  gerarNomeArquivoBackupPessoal,
  montarBackupPessoalJson,
  normalizarFormatoBackupPessoal,
} from "@/lib/user-backup";

describe("P09 — Exportação de backup pessoal do usuário (.json / .csv)", () => {
  it("normaliza formato e gera nomes padronizados com data invertida", () => {
    expect(normalizarFormatoBackupPessoal("json")).toBe("json");
    expect(normalizarFormatoBackupPessoal("csv_respostas")).toBe("csv_respostas");
    expect(normalizarFormatoBackupPessoal("csv_regras")).toBe("csv_regras");
    expect(normalizarFormatoBackupPessoal("qualquer")).toBe("json");

    expect(
      gerarNomeArquivoBackupPessoal({ dataIso: "2026-12-28", formato: "json" }),
    ).toBe("2026-12-28_meu_backup.json");
    expect(
      gerarNomeArquivoBackupPessoal({
        dataIso: "2026-12-28",
        formato: "csv_respostas",
      }),
    ).toBe("2026-12-28_minhas_respostas.csv");
    expect(
      gerarNomeArquivoBackupPessoal({
        dataIso: "2026-12-28",
        formato: "csv_regras",
      }),
    ).toBe("2026-12-28_minhas_regras_bolso.csv");
  });

  it("monta backup JSON pessoal com contagens, checksum SHA-256 e sem vazar tokens", () => {
    const backup = montarBackupPessoalJson({
      exportedAtIso: "2026-12-28T10:45:00.000Z",
      userEmail: "aluno@exemplo.com",
      respostas: [{ id_questao: "400123", acertou: true }],
      regrasBolso: [{ titulo: "Regra 1", conteudo: "Texto {{chave}}" }],
      simulados: [{ banca: "ENARE", nota_pct: 74 }],
      pomodoroSessoes: [{ modo: "questoes", minutos_foco: 47 }],
      configEstudo: { meta_questoes_dia: 50, collector_token_hash: "segredo" },
    });

    expect(backup.schema_version).toBe("1.0");
    expect(backup.counts).toEqual({
      respostas: 1,
      regras_bolso: 1,
      simulados: 1,
      pomodoro_sessoes: 1,
    });
    expect(backup.integrity.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(
      "collector_token_hash" in (backup.data.config_estudo ?? {}),
    ).toBe(false);
  });

  it("gera CSV de respostas em UTF-8 BOM escapando vírgulas, aspas e fórmulas de planilha", () => {
    const csv = gerarCsvRespostasPessoais([
      {
        data_resposta: "2026-12-28",
        id_questao: "400123",
        acertou: true,
        motivo: "acerto_consciente",
        dificuldade: "media",
        grande_area: "Ginecologia e Obstetrícia",
        especialidade: "Obstetrícia",
        tema_central: 'Pré-eclâmpsia "grave"',
        tema: "=SUM(A1:A2)",
        tema_path: "GO > Obstetrícia, Pré-eclâmpsia",
        caderno_nome: "Lista ENARE",
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("data_resposta,id_questao,acertou,motivo");
    expect(csv).toContain('"Pré-eclâmpsia ""grave"""');
    expect(csv).toContain("'=SUM(A1:A2)");
    expect(csv).toContain('"GO > Obstetrícia, Pré-eclâmpsia"');
  });

  it("gera CSV de regras de bolso preservando quebras de linha dentro de aspas", () => {
    const csv = gerarCsvRegrasBolsoPessoais([
      {
        updated_at: "2026-12-28T09:00:00Z",
        grande_area: "Cirurgia",
        motivo_erro: "confundi",
        id_questao: "398412",
        titulo: "Hinchey",
        conteudo: "Linha 1\nLinha 2 {{peritonite}}",
      },
    ]);

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("updated_at,grande_area,motivo_erro,id_questao,titulo,conteudo");
    expect(csv).toContain('"Linha 1\nLinha 2 {{peritonite}}"');
  });
});
