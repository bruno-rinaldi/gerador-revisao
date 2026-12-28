import { describe, expect, it } from "vitest";
import {
  ESPECIALIDADES_ACESSO_DIRETO,
  chaveNotaCorteCustom,
  normalizarNotasCorteCustomMap,
  obterNotaCorteBanca,
  obterNotaCorteComCustom,
} from "@/lib/notas-corte-bancas";

const BANCAS_12 = [
  "EINSTEIN",
  "FELUMA",
  "IAMSPE",
  "INEP",
  "IPSEMG",
  "PSU-MG",
  "SCMSP",
  "SUS-SP",
  "UNESP",
  "UNICAMP",
  "UNIFESP",
  "USP-RP",
];

describe("Notas de corte históricas por banca e especialidade", () => {
  it("inicia a lista de especialidades por Psiquiatria e cobre todas as 12 bancas", () => {
    expect(ESPECIALIDADES_ACESSO_DIRETO[0]).toBe("Psiquiatria");
    expect(ESPECIALIDADES_ACESSO_DIRETO.length).toBeGreaterThanOrEqual(10);

    for (const banca of BANCAS_12) {
      const corte = obterNotaCorteBanca(banca, "Psiquiatria");
      expect(corte).not.toBeNull();
      expect(corte?.cortePrimeiraFasePct).toBeGreaterThan(50);
      if (banca === "SUS-SP") {
        // SUS-SP é 100% prova objetiva (fase única)
        expect(corte?.corteFinalPct).toBeNull();
      } else {
        // Bancas com currículo e/ou prática trazem nota final além da 1ª fase
        expect(corte?.corteFinalPct).toBeGreaterThan(50);
      }
    }
  });

  it("normaliza variações de nome de banca e sinaliza especialidades sem oferta regular", () => {
    const hiae = obterNotaCorteBanca("HIAE", "Psiquiatria");
    expect(hiae?.banca).toBe("EINSTEIN");
    expect(hiae?.cortePrimeiraFasePct).toBeGreaterThan(70);

    const dermEinstein = obterNotaCorteBanca("EINSTEIN", "Dermatologia");
    expect(dermEinstein?.tipoDado).toBe("nao_ofertada");
    expect(dermEinstein?.cortePrimeiraFasePct).toBeNull();

    const uspRp = obterNotaCorteBanca("USP RP", "Clínica Médica");
    expect(uspRp?.banca).toBe("USP-RP");
    expect(uspRp?.corteFinalPct).not.toBeNull();
  });

  it("permite sobrescrever e restaurar notas de corte por banca/especialidade e cadastrar bancas novas (P05)", () => {
    const chavePsu = chaveNotaCorteCustom("Psiquiatria", "PSU-MG");
    expect(chavePsu).toBe("Psiquiatria::PSU-MG");
    expect(chaveNotaCorteCustom("Psiquiatria", "ENARE")).toBe(
      "Psiquiatria::INEP",
    );

    const customMap = normalizarNotasCorteCustomMap({
      [chavePsu]: {
        primeiraFasePct: 76.5,
        notaFinalPct: 83.2,
        observacao: "HC-UFMG · Edital 2026",
      },
      "Psiquiatria::HCPA": {
        primeiraFasePct: 79.0,
        notaFinalPct: null,
        observacao: "Edital HCPA",
      },
      "Psiquiatria::INVALIDA": {
        primeiraFasePct: 150,
      },
    });

    expect(Object.keys(customMap)).toEqual([
      "Psiquiatria::PSU-MG",
      "Psiquiatria::HCPA",
    ]);

    const psuEditado = obterNotaCorteComCustom("PSU-MG", "Psiquiatria", customMap);
    expect(psuEditado?.personalizado).toBe(true);
    expect(psuEditado?.cortePrimeiraFasePct).toBe(76.5);
    expect(psuEditado?.corteFinalPct).toBe(83.2);
    expect(psuEditado?.observacao).toBe("HC-UFMG · Edital 2026");

    // Outra especialidade da mesma banca não é afetada
    const psuCm = obterNotaCorteComCustom("PSU-MG", "Clínica Médica", customMap);
    expect(psuCm?.personalizado).toBeFalsy();
    expect(psuCm?.cortePrimeiraFasePct).not.toBe(76.5);

    // Banca nova fora da tabela histórica funciona normalmente
    const hcpa = obterNotaCorteComCustom("HCPA", "Psiquiatria", customMap);
    expect(hcpa?.personalizado).toBe(true);
    expect(hcpa?.cortePrimeiraFasePct).toBe(79.0);
    expect(hcpa?.corteFinalPct).toBeNull();
  });
});
