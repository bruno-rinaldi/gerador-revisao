import { describe, expect, it } from "vitest";
import {
  ESPECIALIDADES_ACESSO_DIRETO,
  obterNotaCorteBanca,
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
});
