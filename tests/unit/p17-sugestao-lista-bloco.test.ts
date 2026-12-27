import { describe, expect, it } from "vitest";
import {
  calcularDistribuicaoListaBloco,
  extrairTagsSubdivisao,
  sugerirTamanhoListaBloco,
} from "@/lib/lista-bloco-sugestao";

describe("P17 — Sugestão de questões por subdivisão da lista do bloco (Opção B — Híbrida)", () => {
  it("calcula tamanho padrão da lista do bloco a partir da meta diária e quantidade de blocos", () => {
    expect(sugerirTamanhoListaBloco(50, 3)).toBe(17);
    expect(sugerirTamanhoListaBloco(50, 4)).toBe(13);
    expect(sugerirTamanhoListaBloco(50, 1)).toBe(25); // limitado ao teto de 25q por bloco
    expect(sugerirTamanhoListaBloco(15, 4)).toBe(8); // piso mínimo de 8q
  });

  it("extrai tags limpas separadas por '|' ou ';' em tags_estrategia", () => {
    expect(
      extrairTagsSubdivisao("Eletrocardiograma | Exames Laboratoriais | "),
    ).toEqual(["Eletrocardiograma", "Exames Laboratoriais"]);
    expect(extrairTagsSubdivisao(null)).toEqual([]);
  });

  it("distribui exatamente N questões priorizando subdivisões mais fracas em blocos de Revisão", () => {
    const res = calcularDistribuicaoListaBloco({
      tipo: "revisao",
      quantidadeTotal: 15,
      dEffBlocoPct: 55,
      subdivisoes: [
        { nome: "Rastreamento DNA-HPV", peso: 0.85, origem: "historico", detalhe: "30% efetivo" },
        { nome: "Lesões Precursoras (NIC)", peso: 0.55, origem: "historico", detalhe: "60% efetivo" },
        { nome: "Câncer Invasor", peso: 0.25, origem: "historico", detalhe: "90% efetivo" },
      ],
      bancas: [
        { banca: "ENARE", peso: 5, disponiveis: 20 },
        { banca: "PSU MG", peso: 3, disponiveis: 15 },
      ],
    });

    expect(res.modoDistribuicao).toBe("subdivisoes");
    const somaSub = res.itensSubdivisao.reduce((a, b) => a + b.quantidade, 0);
    expect(somaSub).toBe(15);

    // Subdivisão mais fraca deve receber mais questões do que a mais forte
    const qRast = res.itensSubdivisao.find((i) => i.nome === "Rastreamento DNA-HPV")!.quantidade;
    const qInv = res.itensSubdivisao.find((i) => i.nome === "Câncer Invasor")!.quantidade;
    expect(qRast).toBeGreaterThan(qInv);

    // Revisão crítica (<65%) mantém split Pré-teste + Fixação
    expect(res.splitPreTeste).toEqual({ preTeste: 6, fixacao: 9 });
  });

  it("faz fallback para distribuição por Banca-Alvo quando o subtema não possui subdivisões e usa bateria direta em revisão forte", () => {
    const res = calcularDistribuicaoListaBloco({
      tipo: "revisao",
      quantidadeTotal: 12,
      dEffBlocoPct: 82,
      subdivisoes: [],
      bancas: [
        { banca: "ENARE", peso: 5, disponiveis: 15 },
        { banca: "PSU MG", peso: 3, disponiveis: 10 },
        { banca: "SUS SP", peso: 2, disponiveis: 10 },
      ],
    });

    expect(res.modoDistribuicao).toBe("bancas");
    const somaBancas = res.itensBanca.reduce((a, b) => a + b.quantidade, 0);
    expect(somaBancas).toBe(12);
    expect(res.itensBanca[0].banca).toBe("ENARE");
    expect(res.itensBanca[0].quantidade).toBeGreaterThan(
      res.itensBanca[2].quantidade,
    );
    // Revisão forte (>= 65%) vai direto para bateria de fixação sem pré-teste
    expect(res.splitPreTeste).toBeNull();
  });

  it("sempre sugere split Pré-teste + Fixação em blocos de Estudo Novo", () => {
    const res = calcularDistribuicaoListaBloco({
      tipo: "estudo_novo",
      quantidadeTotal: 20,
      dEffBlocoPct: null,
      subdivisoes: [
        { nome: "Diagnóstico", peso: 10, origem: "incidencia", detalhe: "10q nas bancas" },
        { nome: "Tratamento", peso: 10, origem: "incidencia", detalhe: "10q nas bancas" },
      ],
      bancas: [],
    });

    expect(res.modoDistribuicao).toBe("subdivisoes");
    expect(res.itensSubdivisao.map((i) => i.quantidade)).toEqual([10, 10]);
    expect(res.splitPreTeste).toEqual({ preTeste: 8, fixacao: 12 });
  });
});
