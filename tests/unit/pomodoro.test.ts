import { describe, expect, it } from "vitest";
import {
  adiarNotificacaoTeoria,
  avaliarTransicaoPomodoro,
  calcularSegundosExibicao,
  clampFocoMin,
  confirmarInicioDescanso,
  criarEstadoPomodoroInicial,
  formatarTempoMmSs,
  iniciarFocoPomodoro,
  POMODORO_DESCANSO_MIN,
  resetarPomodoro,
} from "@/lib/pomodoro";

const MIN = 60_000;

describe("Pomodoro Inteligente (45–50 min foco + 18 min descanso)", () => {
  it("restringe o tempo de foco entre 45 e 50 min e fixa descanso em 18 min", () => {
    expect(clampFocoMin(30)).toBe(45);
    expect(clampFocoMin(47)).toBe(47);
    expect(clampFocoMin(60)).toBe(50);

    const init = criarEstadoPomodoroInicial();
    expect(init.focoMin).toBe(45);
    expect(init.descansoMin).toBe(18);
    expect(POMODORO_DESCANSO_MIN).toBe(18);
    expect(formatarTempoMmSs(45 * 60)).toBe("45:00");
  });

  it("em modo Questões: após 45 min aguarda a 1ª questão e inicia 18 min de descanso automaticamente", () => {
    const t0 = 1_700_000_000_000;
    const rodando = iniciarFocoPomodoro(criarEstadoPomodoroInicial(45, "questoes"), t0);

    // Aos 44 min continua em foco
    const aos44 = avaliarTransicaoPomodoro(rodando, t0 + 44 * MIN, false);
    expect(aos44.next.fase).toBe("foco");
    expect(calcularSegundosExibicao(aos44.next, t0 + 44 * MIN)).toBe(60);

    // Aos 45 min entra em aguardando_gatilho (não inicia descanso ainda)
    const aos45 = avaliarTransicaoPomodoro(rodando, t0 + 45 * MIN, false);
    expect(aos45.next.fase).toBe("aguardando_gatilho");
    expect(aos45.evento).toBe("entrou_aguardando");

    // Aos 46 min conclui a 1ª questão -> inicia descanso de 18 min automaticamente!
    const comQuestao = avaliarTransicaoPomodoro(aos45.next, t0 + 46 * MIN, true);
    expect(comQuestao.next.fase).toBe("descanso");
    expect(comQuestao.next.gatilhoDescanso).toBe("questao");
    expect(comQuestao.evento).toBe("iniciou_descanso_questao");
    expect(calcularSegundosExibicao(comQuestao.next, t0 + 46 * MIN)).toBe(18 * 60);

    // Após 18 min de descanso -> conclui ciclo
    const fimDescanso = avaliarTransicaoPomodoro(
      comQuestao.next,
      t0 + 46 * MIN + 18 * MIN,
      false,
    );
    expect(fimDescanso.next.fase).toBe("descanso_concluido");
    expect(fimDescanso.next.ciclosConcluidos).toBe(1);
    expect(fimDescanso.evento).toBe("fim_descanso");
  });

  it("em modo Questões sem questão até 50 min (estudando teoria): emite notificação e só inicia descanso ao confirmar", () => {
    const t0 = 1_700_000_000_000;
    const rodando = iniciarFocoPomodoro(criarEstadoPomodoroInicial(45, "questoes"), t0);
    const aos45 = avaliarTransicaoPomodoro(rodando, t0 + 45 * MIN, false).next;

    // Sem nenhuma questão até 50 min -> dispara notificação interativa de teoria
    const aos50 = avaliarTransicaoPomodoro(aos45, t0 + 50 * MIN, false);
    expect(aos50.next.fase).toBe("aguardando_confirmacao_teoria");
    expect(aos50.evento).toBe("notificar_teoria");

    // Continua aguardando resposta do usuário (não inicia descanso sozinho)
    const aos52 = avaliarTransicaoPomodoro(aos50.next, t0 + 52 * MIN, false);
    expect(aos52.next.fase).toBe("aguardando_confirmacao_teoria");

    // Usuário adia +5 min
    const adiado = adiarNotificacaoTeoria(aos52.next, t0 + 52 * MIN, 5);
    expect(adiado.fase).toBe("aguardando_gatilho");

    // Usuário responde confirmando o descanso -> inicia 18 min
    const descansando = confirmarInicioDescanso(adiado, t0 + 54 * MIN);
    expect(descansando.fase).toBe("descanso");
    expect(descansando.gatilhoDescanso).toBe("confirmacao_manual");
    expect(calcularSegundosExibicao(descansando, t0 + 54 * MIN)).toBe(18 * 60);
  });

  it("em modo Teoria: emite notificação imediatamente ao concluir o tempo de foco", () => {
    const t0 = 1_700_000_000_000;
    const rodando = iniciarFocoPomodoro(criarEstadoPomodoroInicial(48, "teoria"), t0);

    const aos48 = avaliarTransicaoPomodoro(rodando, t0 + 48 * MIN, false);
    expect(aos48.next.fase).toBe("aguardando_confirmacao_teoria");
    expect(aos48.evento).toBe("notificar_teoria");

    const resetado = resetarPomodoro(aos48.next);
    expect(resetado.fase).toBe("ocioso");
  });
});
