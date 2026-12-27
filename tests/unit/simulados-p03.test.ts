import { describe, expect, it } from "vitest";
import type { CatalogoDbRow } from "@/lib/catalogo-service";
import { calcularAnaliseDesempenho } from "@/lib/estatisticas-service";
import {
  calcularNotaSimuladoPct,
  validarSimuladoInput,
} from "@/lib/simulados-service";

describe("P03 — Registro de Simulados e Provas na Íntegra (Domingos)", () => {
  it("valida entrada de simulado e rejeita acertos maiores que o total de questões", () => {
    const valido = validarSimuladoInput({
      data_realizacao: "2026-12-27",
      banca: "PSU MG",
      ano: 2025,
      titulo: "Prova R1 na íntegra",
      total_questoes: 75,
      total_acertos: 58,
      tempo_minutos: 210,
      acertos_por_area: {
        "Clínica Médica": { acertos: 12, total: 15 },
        Cirurgia: { acertos: 11, total: 15 },
      },
      observacoes: "Boa gestão de tempo",
    });

    expect(valido.ok).toBe(true);
    expect(calcularNotaSimuladoPct(58, 75)).toBe(77.3);

    const invalidoTotal = validarSimuladoInput({
      data_realizacao: "2026-12-27",
      banca: "ENARE",
      total_questoes: 100,
      total_acertos: 105,
    });
    expect(invalidoTotal.ok).toBe(false);

    const invalidoArea = validarSimuladoInput({
      data_realizacao: "2026-12-27",
      banca: "ENARE",
      total_questoes: 100,
      total_acertos: 70,
      acertos_por_area: {
        Pediatria: { acertos: 22, total: 20 },
      },
    });
    expect(invalidoArea.ok).toBe(false);
  });

  it("integra simulados à curva de Evolução e soma ao indicador 'Na própria banca' em /estatisticas", () => {
    const catalogo: CatalogoDbRow[] = [
      {
        id: "s1",
        slug: "cardio-has",
        grande_area: "Clínica Médica",
        especialidade: "Cardiologia",
        bloco_tema: "CARDIOLOGIA",
        subtema: "Hipertensão Arterial",
        subtema_secundario: null,
        nivel_complexidade: 1,
        ordem_pedagogica: 1,
        aliases: [],
        ativo: true,
      },
    ];

    const analise = calcularAnaliseDesempenho({
      respostas: [
        {
          id_questao: "q-10",
          data_resposta: "2026-12-20",
          acertou: true,
          motivo: "acerto_consciente",
          dificuldade: "media",
          grande_area: "Clínica Médica",
          especialidade: "Cardiologia",
          tema_central: "CARDIOLOGIA",
          caderno_nome: "Revisão Geral",
          subtema_id: "s1",
        },
      ],
      provas: [
        {
          instituicao: "PSU MG",
          ano: 2025,
          id_questao: "p-1",
          grande_area: "Clínica Médica",
          tema_central: "CARDIOLOGIA",
          subtema_id: "s1",
        },
      ],
      catalogo,
      provasAlvo: [{ instituicao: "PSU MG", peso: 3 }],
      snapshots: [
        {
          data_snapshot: "2026-12-20",
          total_respostas: 1,
          acerto_geral_pct: 100,
          nota_media_q1_pct: 90,
        },
      ],
      simulados: [
        {
          id: "sim-1",
          data_realizacao: "2026-12-27",
          banca: "PSU-MG",
          ano: 2025,
          titulo: "PSU-MG 2025 (papel)",
          total_questoes: 75,
          total_acertos: 60,
          nota_pct: 80,
          tempo_minutos: 210,
          acertos_por_area: {
            "Clínica Médica": { acertos: 12, total: 15 },
          },
          observacoes: null,
        },
      ],
    });

    expect(analise.simulados).toHaveLength(1);
    expect(analise.simulados[0].nota_pct).toBe(80);

    const psumg = analise.predicoesProvas.find(
      (p) => p.instituicao === "PSU MG",
    );
    expect(psumg).toBeDefined();
    expect(psumg?.naPropriaBanca).toEqual({
      acertos: 60,
      total: 75,
      pct: 80,
    });
  });
});
