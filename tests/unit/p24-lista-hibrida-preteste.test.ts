import { describe, expect, it } from "vitest";
import {
  isProvaRPlus,
  selecionarQuestoesListaBloco,
  type QuestaoCandidataListaBloco,
} from "@/lib/lista-bloco-sugestao";

function makePool(): QuestaoCandidataListaBloco[] {
  return [
    // Acesso Direto — subdivisões distintas, anos recentes, níveis variados
    { idQuestao: "101", banca: "PSU-MG", ano: 2025, nivel: "Médio", isAlvo: true, pesoBanca: 5, isRPlus: false, subdivisao: "Faixa etária" },
    { idQuestao: "102", banca: "ENARE", ano: 2025, nivel: "Fácil", isAlvo: true, pesoBanca: 4, isRPlus: false, subdivisao: "ASC-US / LSIL" },
    { idQuestao: "103", banca: "USP-SP", ano: 2024, nivel: "Médio", isAlvo: false, pesoBanca: 1, isRPlus: false, subdivisao: "HSIL / Colposcopia" },
    { idQuestao: "104", banca: "SUS-SP", ano: 2025, nivel: "Médio", isAlvo: false, pesoBanca: 1, isRPlus: false, subdivisao: "Gestantes / HIV" },
    { idQuestao: "105", banca: "IPSEMG", ano: 2024, nivel: "Fácil", isAlvo: true, pesoBanca: 3, isRPlus: false, subdivisao: "Vacina HPV" },
    { idQuestao: "106", banca: "UNICAMP", ano: 2025, nivel: "Médio", isAlvo: false, pesoBanca: 1, isRPlus: false, subdivisao: "AGC / AIS" },
    { idQuestao: "107", banca: "PSU-MG", ano: 2024, nivel: "Difícil", isAlvo: true, pesoBanca: 5, isRPlus: false, subdivisao: "HSIL / Colposcopia" },
    { idQuestao: "108", banca: "ENARE", ano: 2023, nivel: "Difícil", isAlvo: true, pesoBanca: 4, isRPlus: false, subdivisao: "Gestantes / HIV" },
    { idQuestao: "109", banca: "PSU-MG", ano: 2023, nivel: "Médio", isAlvo: true, pesoBanca: 5, isRPlus: false, subdivisao: "ASC-US / LSIL" },
    { idQuestao: "110", banca: "SCM-BH", ano: 2024, nivel: "Médio", isAlvo: false, pesoBanca: 1, isRPlus: false, subdivisao: "AGC / AIS" },
    { idQuestao: "111", banca: "UNIFESP", ano: 2023, nivel: "Difícil", isAlvo: false, pesoBanca: 1, isRPlus: false, subdivisao: "HSIL / Colposcopia" },
    { idQuestao: "112", banca: "AMRIGS", ano: 2024, nivel: "Médio", isAlvo: false, pesoBanca: 1, isRPlus: false, subdivisao: "Zona de transformação" },
    // Questões R+ (especialidades)
    { idQuestao: "201", banca: "USP-SP", ano: 2025, nivel: "Difícil", isAlvo: false, pesoBanca: 1, isRPlus: true, subdivisao: "HSIL / Colposcopia" },
    { idQuestao: "202", banca: "PSU-MG", ano: 2025, nivel: "Difícil", isAlvo: true, pesoBanca: 5, isRPlus: true, subdivisao: "AGC / AIS" },
    { idQuestao: "203", banca: "ENARE", ano: 2024, nivel: "Difícil", isAlvo: true, pesoBanca: 4, isRPlus: true, subdivisao: "Gestantes / HIV" },
  ];
}

describe("P24 — Lista Híbrida (70% IDs + 30% Livre), Pré-teste Admin e Dosagem R+", () => {
  it("detecta corretamente provas R+ / especialidades vs Acesso Direto", () => {
    expect(isProvaRPlus("Acesso Direto", "PSU-MG")).toBe(false);
    expect(isProvaRPlus(null, "ENARE")).toBe(false);
    expect(isProvaRPlus("R+ Clínica Médica", "USP-SP")).toBe(true);
    expect(isProvaRPlus("Pré-requisito em Cirurgia", "PSU-MG")).toBe(true);
    expect(isProvaRPlus("R3 Pediatria", "ENARE")).toBe(true);
    expect(isProvaRPlus("Acesso Direto", "USP-SP R+")).toBe(true);
  });

  it("gera 70% IDs prontos (~65% Provas-Alvo + ~35% Outras) e 30% Cota Livre para usuário padrão", () => {
    const res = selecionarQuestoesListaBloco({
      tipo: "estudo_novo",
      quantidadeTotal: 10,
      dEffBlocoPct: null,
      isAdmin: false,
      candidatas: makePool(),
    });

    expect(res.quantidadeTotal).toBe(10);
    expect(res.preTeste).toHaveLength(0);
    expect(res.todosIds).toHaveLength(7); // 70%
    expect(res.cotaLivre).toBe(3); // 30%
    expect(res.qtdProvasAlvo).toBeGreaterThanOrEqual(4);
    expect(res.qtdOutrasBancas).toBeGreaterThanOrEqual(2);
    // Estudo novo não inclui R+
    expect(res.qtdRPlus).toBe(0);
    expect(res.todosIds.every((q) => !q.isRPlus)).toBe(true);
  });

  it("converte automaticamente a falta de estoque inédito em Cota Livre", () => {
    const poolCurto = makePool().slice(0, 4);
    const res = selecionarQuestoesListaBloco({
      tipo: "estudo_novo",
      quantidadeTotal: 10,
      dEffBlocoPct: null,
      isAdmin: false,
      candidatas: poolCurto,
    });

    expect(res.todosIds).toHaveLength(4);
    expect(res.cotaLivre).toBe(6);
  });

  it("para Admin, separa 5–8 primeiras questões para Pré-teste (inéditas, recentes, 1 por subdivisão distinta e 0% R+)", () => {
    const res = selecionarQuestoesListaBloco({
      tipo: "estudo_novo",
      quantidadeTotal: 15,
      dEffBlocoPct: null,
      isAdmin: true,
      candidatas: makePool(),
    });

    // 70% de 15 = 11 IDs (ou 10/11); Pré-teste entre 5 e 8
    expect(res.todosIds.length).toBe(11);
    expect(res.cotaLivre).toBe(4);
    expect(res.preTeste.length).toBeGreaterThanOrEqual(5);
    expect(res.preTeste.length).toBeLessThanOrEqual(8);
    expect(res.preTeste.every((q) => !q.isRPlus)).toBe(true);

    // Subdivisões distintas no pré-teste (cobertura diagnóstica)
    const subdivsPre = new Set(res.preTeste.map((q) => q.subdivisao));
    expect(subdivsPre.size).toBe(res.preTeste.length);

    // Sem duplicação entre Pré-teste e Fixação
    const idsPre = new Set(res.preTeste.map((q) => q.idQuestao));
    expect(res.fixacao.every((q) => !idsPre.has(q.idQuestao))).toBe(true);
  });

  it("dosa R+ apenas em revisões consolidadas (>= 70%), zerando em revisões < 70%", () => {
    const revFraca = selecionarQuestoesListaBloco({
      tipo: "revisao",
      quantidadeTotal: 15,
      dEffBlocoPct: 58,
      isAdmin: false,
      candidatas: makePool(),
    });
    expect(revFraca.qtdRPlus).toBe(0);

    const revMadura = selecionarQuestoesListaBloco({
      tipo: "revisao",
      quantidadeTotal: 15,
      dEffBlocoPct: 78,
      isAdmin: false,
      candidatas: makePool(),
    });
    expect(revMadura.qtdRPlus).toBeGreaterThanOrEqual(1);
    expect(revMadura.qtdRPlus).toBeLessThanOrEqual(3);
    expect(revMadura.todosIds).toHaveLength(11);
    expect(revMadura.cotaLivre).toBe(4);

    // Mesmo no Admin com revisão >= 70%, Pré-teste continua 0% R+ e R+ só entra na Fixação
    const revMaduraAdmin = selecionarQuestoesListaBloco({
      tipo: "revisao",
      quantidadeTotal: 15,
      dEffBlocoPct: 82,
      isAdmin: true,
      candidatas: makePool(),
    });
    expect(revMaduraAdmin.preTeste.every((q) => !q.isRPlus)).toBe(true);
    expect(revMaduraAdmin.fixacao.some((q) => q.isRPlus)).toBe(true);
  });
});
