import { describe, expect, it } from "vitest";
import {
  PERFIS_ROTINA_PRESETS,
  calcularMetaQuestoesSugerida,
  gerarCronogramaPersonalizado,
  sugerirDataLimiteMateriaNova,
} from "@/lib/rotina-personalizada";

describe("P18 — Motor de Rotina Personalizada", () => {
  it("fornece presets coerentes para os 4 perfis principais de rotina", () => {
    expect(Object.keys(PERFIS_ROTINA_PRESETS)).toEqual([
      "internato",
      "plantonista",
      "exclusivo",
      "leve",
    ]);
    expect(PERFIS_ROTINA_PRESETS.internato.minutosPorBloco).toBe(45);
    expect(PERFIS_ROTINA_PRESETS.exclusivo.minutosPorBloco).toBe(50);
    expect(PERFIS_ROTINA_PRESETS.leve.minutosPorBloco).toBe(30);
    expect(PERFIS_ROTINA_PRESETS.plantonista.agenda.sab).toBe(0);
    expect(PERFIS_ROTINA_PRESETS.plantonista.agenda.dom).toBeGreaterThan(0);
  });

  it("calcula meta diária de questões arredondada em múltiplos de 5 conforme horas médias e ritmo", () => {
    const agenda3h = {
      seg: 180,
      ter: 180,
      qua: 180,
      qui: 180,
      sex: 180,
      sab: 0,
      dom: 180,
    };

    // 3h/dia * 14 = 42 -> arredonda para 40
    expect(calcularMetaQuestoesSugerida(agenda3h, "sustentavel")).toBe(40);
    // 3h/dia * 18 = 54 -> arredonda para 55
    expect(calcularMetaQuestoesSugerida(agenda3h, "moderado")).toBe(55);
    // 3h/dia * 24 = 72 -> arredonda para 70
    expect(calcularMetaQuestoesSugerida(agenda3h, "intensivo")).toBe(70);

    // Clamp inferior e superior
    const agendaMinima = { seg: 30, ter: 0, qua: 0, qui: 0, sex: 0, sab: 0, dom: 0 };
    expect(calcularMetaQuestoesSugerida(agendaMinima, "sustentavel")).toBe(20);

    const agendaExtrema = { seg: 600, ter: 600, qua: 600, qui: 600, sex: 600, sab: 600, dom: 180 };
    expect(calcularMetaQuestoesSugerida(agendaExtrema, "intensivo")).toBe(200);
  });

  it("sugere data limite de matéria nova 45 dias antes da prova-alvo mais próxima", () => {
    const limite = sugerirDataLimiteMateriaNova([
      { instituicao: "PSU-MG", peso: 5, dataProva: "2027-11-15" },
      { instituicao: "ENARE", peso: 4, dataProva: "2027-10-18" },
    ]);
    // 2027-10-18 menos 45 dias = 2027-09-03
    expect(limite).toBe("2027-09-03");

    expect(sugerirDataLimiteMateriaNova([], "2026-09-18")).toBe("2026-09-18");
  });

  it("gera cronograma personalizado completo com modo da trilha, carga e diagnósticos", () => {
    const res = gerarCronogramaPersonalizado({
      perfil: "internato",
      baseTeorica: "construcao",
      agendaFixa: {
        seg: 135,
        ter: 135,
        qua: 135,
        qui: 135,
        sex: 135,
        sab: 0,
        dom: 180,
      },
      minutosPorBloco: 45,
      ritmo: "moderado",
      metaQuestoesManual: null,
      divisaoModo: "auto",
      descansoProgressivo: true,
      provasAlvo: [
        { instituicao: "PSU-MG", peso: 5, dataProva: "2027-11-15" },
        { instituicao: "ENARE", peso: 4, dataProva: "2027-10-18" },
      ],
      dataInicioPreparacao: "2027-01-04",
      dataLimiteMateriaNovaManual: null,
    });

    expect(res.config.modo_trilha).toBe("hibrido");
    expect(res.config.pct_revisao).toBeNull();
    expect(res.config.minutos_por_bloco).toBe(45);
    expect(res.config.meta_questoes_dia).toBe(40); // 2.25h * 18 = 40.5 -> 40
    expect(res.config.data_limite_materia_nova).toBe("2027-09-03");
    expect(res.resumo.horasSemanais).toBe(14.3);
    expect(res.resumo.blocosEstudoSemana).toBe(15); // 5 dias * 3 blocos (dom é simulado)
    expect(res.resumo.pctRevisaoPrevisto).toBe(50);
    expect(res.alertas.some((a) => a.tipo === "ok")).toBe(true);
    expect(res.alertas.some((a) => a.tipo === "warn")).toBe(false);
  });

  it("emite alertas de viabilidade quando carga é baixa/excessiva, sem dia de folga ou domingo zerado", () => {
    const resBaixaSemDom = gerarCronogramaPersonalizado({
      perfil: "leve",
      baseTeorica: "reta_final",
      agendaFixa: {
        seg: 60,
        ter: 60,
        qua: 60,
        qui: 60,
        sex: 60,
        sab: 60,
        dom: 0,
      },
      minutosPorBloco: 30,
      ritmo: "sustentavel",
      metaQuestoesManual: 35,
      divisaoModo: "70",
      descansoProgressivo: false,
      provasAlvo: [{ instituicao: "ENARE", peso: 5, dataProva: "2027-10-18" }],
      dataInicioPreparacao: "2027-01-04",
      dataLimiteMateriaNovaManual: "2027-09-01",
    });

    expect(resBaixaSemDom.config.modo_trilha).toBe("incidencia");
    expect(resBaixaSemDom.config.pct_revisao).toBe(70);
    expect(resBaixaSemDom.config.meta_questoes_dia).toBe(35);
    expect(resBaixaSemDom.config.data_limite_materia_nova).toBe("2027-09-01");
    expect(resBaixaSemDom.alertas.some((a) => a.codigo === "carga_baixa")).toBe(true);
    expect(resBaixaSemDom.alertas.some((a) => a.codigo === "domingo_zerado")).toBe(true);

    const resAltaSemFolga = gerarCronogramaPersonalizado({
      perfil: "exclusivo",
      baseTeorica: "intermediaria",
      agendaFixa: {
        seg: 360,
        ter: 360,
        qua: 360,
        qui: 360,
        sex: 360,
        sab: 360,
        dom: 180,
      },
      minutosPorBloco: 50,
      ritmo: "intensivo",
      metaQuestoesManual: null,
      divisaoModo: "auto",
      descansoProgressivo: true,
      provasAlvo: [],
      dataInicioPreparacao: "2027-01-04",
      dataLimiteMateriaNovaManual: null,
    });

    expect(resAltaSemFolga.config.modo_trilha).toBe("incidencia");
    expect(resAltaSemFolga.alertas.some((a) => a.codigo === "carga_alta")).toBe(true);
    expect(resAltaSemFolga.alertas.some((a) => a.codigo === "sem_folga")).toBe(true);
  });
});
