import { describe, expect, it } from "vitest";
import {
  gerarNomeArquivoBackup,
  listarTabelasPorEscopo,
  montarSnapshotBackupAdmin,
  podeGerarBackupAdmin,
  sanitizarLinhaPerfil,
  validarSnapshotBackupAdmin,
} from "@/lib/admin-backup";
import { parseBackupCliArgs } from "../../scripts/lib/admin-backup-core.mjs";

describe("P01 — Backup da Base de Dados pelo Admin (gerador_revisao)", () => {
  it("autoriza backup exclusivamente para contas com role admin", () => {
    expect(podeGerarBackupAdmin("admin")).toBe(true);
    expect(podeGerarBackupAdmin("user")).toBe(false);
    expect(podeGerarBackupAdmin(null)).toBe(false);
    expect(podeGerarBackupAdmin(undefined)).toBe(false);
  });

  it("gera nomes padronizados com data invertida para JSON e Gzip", () => {
    expect(
      gerarNomeArquivoBackup({
        dataIso: "2026-12-27",
        scope: "completo",
        gzip: false,
      }),
    ).toBe("2026-12-27_backup_gerador_revisao.json");

    expect(
      gerarNomeArquivoBackup({
        dataIso: "2026-12-27",
        scope: "completo",
        gzip: true,
      }),
    ).toBe("2026-12-27_backup_gerador_revisao.json.gz");

    expect(
      gerarNomeArquivoBackup({
        dataIso: "2026-12-27",
        scope: "compartilhado",
        gzip: true,
      }),
    ).toBe("2026-12-27_backup_gerador_revisao_compartilhado.json.gz");
  });

  it("lista as 13 tabelas no escopo completo e apenas catálogo+provas no compartilhado", () => {
    const completo = listarTabelasPorEscopo("completo").map((t) => t.table);
    expect(completo).toHaveLength(13);
    expect(completo).toContain("perfis");
    expect(completo).toContain("provas_questoes");
    expect(completo).toContain("historico_evolucao_usuario");
    expect(completo).toContain("simulados_usuario");
    expect(completo).toContain("sessoes_socraticas_usuario");
    expect(completo).toContain("pomodoro_sessoes_usuario");

    const compartilhado = listarTabelasPorEscopo("compartilhado").map(
      (t) => t.table,
    );
    expect(compartilhado).toEqual(["subtemas_catalogo", "provas_questoes"]);
  });

  it("remove collector_token_hash ao sanitizar perfis", () => {
    const limpo = sanitizarLinhaPerfil({
      user_id: "u-1",
      email: "admin@exemplo.com",
      role: "admin",
      created_at: "2026-12-01T00:00:00Z",
      collector_token_hash: "sha256-super-sensivel",
    });

    expect(limpo).toEqual({
      user_id: "u-1",
      email: "admin@exemplo.com",
      role: "admin",
      created_at: "2026-12-01T00:00:00Z",
    });
    expect("collector_token_hash" in limpo).toBe(false);
  });

  it("monta snapshot com checksum SHA-256 e detecta adulteração na validação", () => {
    const snapshot = montarSnapshotBackupAdmin({
      exportedAtIso: "2026-12-27T13:30:00.000Z",
      exportedBy: "bru.rin@gmail.com",
      scope: "compartilhado",
      tables: {
        subtemas_catalogo: [{ id: "s1", slug: "cardio-has" }],
        provas_questoes: [{ id: "q1", instituicao: "ENARE", ano: 2025 }],
      },
    });

    expect(snapshot.schema).toBe("gerador_revisao");
    expect(snapshot.schema_version).toBe("1.0");
    expect(snapshot.counts).toEqual({
      subtemas_catalogo: 1,
      provas_questoes: 1,
    });
    expect(snapshot.integrity.sha256).toMatch(/^[a-f0-9]{64}$/);

    const ok = validarSnapshotBackupAdmin(JSON.stringify(snapshot));
    expect(ok.ok).toBe(true);

    // Adulteração em 1 registro deve invalidar o checksum SHA-256
    const adulterado = {
      ...snapshot,
      tables: {
        ...snapshot.tables,
        provas_questoes: [{ id: "q1", instituicao: "OUTRA", ano: 2025 }],
      },
    };
    const fail = validarSnapshotBackupAdmin(JSON.stringify(adulterado));
    expect(fail.ok).toBe(false);
    if (!fail.ok) {
      expect(fail.error).toContain("SHA-256");
    }
  });

  it("interpreta argumentos do CLI local npm run admin:backup com segurança", () => {
    expect(parseBackupCliArgs([])).toEqual({
      ok: true,
      scope: "completo",
      gzip: false,
      outDir: "backups",
    });

    expect(
      parseBackupCliArgs(["--scope=compartilhado", "--gzip", "--out=meus-backups"]),
    ).toEqual({
      ok: true,
      scope: "compartilhado",
      gzip: true,
      outDir: "meus-backups",
    });

    const invalido = parseBackupCliArgs(["--scope=invalido"]);
    expect(invalido.ok).toBe(false);
  });
});
