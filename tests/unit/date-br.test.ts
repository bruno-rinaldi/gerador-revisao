import { describe, expect, it } from "vitest";
import { APP_TIMEZONE, getHojeIso } from "@/lib/date-br";
import { getHojeIso as getHojeIsoFromHoje } from "@/lib/hoje-service";

describe("Fuso horário oficial de Brasília (America/Sao_Paulo)", () => {
  it("exporta America/Sao_Paulo como fuso padrão do app", () => {
    expect(APP_TIMEZONE).toBe("America/Sao_Paulo");
  });

  it("mantém o dia 27/12 às 23h11 BRT mesmo quando já é 28/12 02h11 UTC na Vercel", () => {
    const noiteEmBrasilia = new Date("2026-12-28T02:11:00.000Z"); // 23:11:00 BRT de 27/12
    expect(getHojeIso(noiteEmBrasilia)).toBe("2026-12-27");
    expect(getHojeIsoFromHoje(noiteEmBrasilia)).toBe("2026-12-27");
  });

  it("vira o dia exatamente às 00h00 BRT (03h00 UTC)", () => {
    const umMinutoAntes = new Date("2026-12-28T02:59:59.000Z"); // 23:59:59 BRT de 27/12
    const meiaNoiteBrt = new Date("2026-12-28T03:00:00.000Z"); // 00:00:00 BRT de 28/12

    expect(getHojeIso(umMinutoAntes)).toBe("2026-12-27");
    expect(getHojeIso(meiaNoiteBrt)).toBe("2026-12-28");
  });
});
