import { describe, expect, it } from "vitest";
import {
  calcularMinutosFocoReais,
  calcularResumoPomodoro,
  formatarMinutosEmHoras,
  validarPomodoroSessaoInput,
  type PomodoroSessaoItem,
} from "@/lib/pomodoro-historico";

describe("P06 — Histórico de sessões do Pomodoro (45–50/18)", () => {
  it("calcula minutos reais de foco respeitando limites seguros (1..180 min)", () => {
    const inicio = Date.parse("2026-12-28T11:00:00.000Z");
    const fim47 = Date.parse("2026-12-28T11:47:20.000Z");
    expect(calcularMinutosFocoReais(inicio, fim47, 45)).toBe(47);

    // Se timestamps inválidos ou invertidos, cai no fallback (focoMin)
    expect(calcularMinutosFocoReais(null, fim47, 45)).toBe(45);
    expect(calcularMinutosFocoReais(fim47, inicio, 48)).toBe(48);

    // Limita a 180 min caso o usuário deixe a aba aberta por muitas horas
    const fim5h = inicio + 300 * 60_000;
    expect(calcularMinutosFocoReais(inicio, fim5h, 45)).toBe(180);
  });

  it("valida payload de criação de sessão Pomodoro e rejeita valores fora de faixa", () => {
    const ok = validarPomodoroSessaoInput({
      modo: "questoes",
      minutosFoco: 47,
      gatilhoFim: "questao",
      iniciadaEm: "2026-12-28T11:00:00.000Z",
      finalizadaEm: "2026-12-28T11:47:00.000Z",
    });
    expect(ok.ok).toBe(true);

    const bad = validarPomodoroSessaoInput({
      modo: "questoes",
      minutosFoco: 0,
      gatilhoFim: "questao",
      iniciadaEm: "2026-12-28T11:00:00.000Z",
      finalizadaEm: "2026-12-28T11:47:00.000Z",
    });
    expect(bad.ok).toBe(false);
  });

  it("formata minutos líquidos em horas e minutos de forma legível", () => {
    expect(formatarMinutosEmHoras(0)).toBe("0 min");
    expect(formatarMinutosEmHoras(45)).toBe("45 min");
    expect(formatarMinutosEmHoras(60)).toBe("1h");
    expect(formatarMinutosEmHoras(137)).toBe("2h 17m");
  });

  it("agrega janela de 7 dias com split Questões x Teoria, médias e streak consecutivo", () => {
    const sessoes: PomodoroSessaoItem[] = [
      {
        id: "s1",
        data_referencia: "2026-12-28",
        modo: "questoes",
        minutos_foco: 48,
        gatilho_fim: "questao",
        iniciada_em: "2026-12-28T11:00:00.000Z",
        finalizada_em: "2026-12-28T11:48:00.000Z",
      },
      {
        id: "s2",
        data_referencia: "2026-12-28",
        modo: "teoria",
        minutos_foco: 45,
        gatilho_fim: "confirmacao_manual",
        iniciada_em: "2026-12-28T13:00:00.000Z",
        finalizada_em: "2026-12-28T13:45:00.000Z",
      },
      {
        id: "s3",
        data_referencia: "2026-12-27",
        modo: "questoes",
        minutos_foco: 50,
        gatilho_fim: "questao",
        iniciada_em: "2026-12-27T11:00:00.000Z",
        finalizada_em: "2026-12-27T11:50:00.000Z",
      },
      {
        // Fora da janela de 7 dias (mas existe no histórico geral)
        id: "s-antiga",
        data_referencia: "2026-12-10",
        modo: "teoria",
        minutos_foco: 45,
        gatilho_fim: "confirmacao_manual",
        iniciada_em: "2026-12-10T11:00:00.000Z",
        finalizada_em: "2026-12-10T11:45:00.000Z",
      },
    ];

    const resumo = calcularResumoPomodoro(sessoes, "2026-12-28", 7);
    expect(resumo.dias).toHaveLength(7);
    expect(resumo.totalMinutos).toBe(143);
    expect(resumo.totalCiclos).toBe(3);
    expect(resumo.minutosQuestoes).toBe(98);
    expect(resumo.minutosTeoria).toBe(45);
    expect(resumo.pctQuestoes).toBe(69);
    expect(resumo.pctTeoria).toBe(31);
    expect(resumo.diasAtivos).toBe(2);
    expect(resumo.mediaPorDiaAtivoMin).toBe(72);
    expect(resumo.streakDias).toBe(2);

    const hojeDia = resumo.dias[resumo.dias.length - 1];
    expect(hojeDia.dataIso).toBe("2026-12-28");
    expect(hojeDia.minutosQuestoes).toBe(48);
    expect(hojeDia.minutosTeoria).toBe(45);
    expect(hojeDia.minutosTotal).toBe(93);
    expect(hojeDia.ciclos).toBe(2);
  });

  it("preserva streak de ontem se hoje ainda não houve ciclo concluído", () => {
    const sessoes: PomodoroSessaoItem[] = [
      {
        id: "s1",
        data_referencia: "2026-12-27",
        modo: "questoes",
        minutos_foco: 45,
        gatilho_fim: "questao",
        iniciada_em: "2026-12-27T11:00:00.000Z",
        finalizada_em: "2026-12-27T11:45:00.000Z",
      },
      {
        id: "s2",
        data_referencia: "2026-12-26",
        modo: "questoes",
        minutos_foco: 45,
        gatilho_fim: "questao",
        iniciada_em: "2026-12-26T11:00:00.000Z",
        finalizada_em: "2026-12-26T11:45:00.000Z",
      },
    ];

    const resumo = calcularResumoPomodoro(sessoes, "2026-12-28", 7);
    expect(resumo.streakDias).toBe(2);
  });
});
