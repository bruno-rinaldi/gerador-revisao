"use client";

import Link from "next/link";
import type {
  PainelEstatisticasData,
  QuadranteTipo,
} from "@/lib/estatisticas-service";
import type { MotivoResposta } from "@/lib/parsers/respostas-json";

const GA_STYLE: Record<string, string> = {
  "Clínica Médica": "bg-[#e8f0fe] text-[#174ea6] border-[#aecbfa]",
  Cirurgia: "bg-[#fce8e6] text-[#a50e0e] border-[#f6aea9]",
  "Ginecologia e Obstetrícia": "bg-[#fce4ec] text-[#ad1457] border-[#f48fb1]",
  Pediatria: "bg-[#e6f4ea] text-[#137333] border-[#a8dab5]",
  "Medicina Preventiva": "bg-[#fef7e0] text-[#b06000] border-[#fdd663]",
  Outros: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
};

const QUADRANTE_STYLE: Record<QuadranteTipo, string> = {
  consolidado: "bg-[#e6f4ea] text-[#137333]",
  aprofundar: "bg-[#e8f0fe] text-[#1a73e8]",
  critico_alto_volume: "bg-[#fef7e0] text-[#b06000]",
  prioridade_maxima: "bg-[#fce8e6] text-[#c5221f]",
};

const MOTIVOS_ERRO_LIST: Array<{
  key: MotivoResposta;
  label: string;
  bar: string;
}> = [
  { key: "nao_sei", label: "[1] Não sei", bar: "bg-[#d93025]" },
  { key: "confundi", label: "[2] Confundi", bar: "bg-[#f9ab00]" },
  { key: "interpretacao", label: "[3] Interpretação", bar: "bg-[#e37400]" },
  { key: "atencao", label: "[4] Atenção", bar: "bg-[#1a73e8]" },
  { key: "chute", label: "[5] Chute", bar: "bg-[#8430ce]" },
  {
    key: "nao_classificado",
    label: "Não classificado",
    bar: "bg-[#80868b]",
  },
];

export function EstatisticasDashboard({
  data,
}: {
  data: PainelEstatisticasData;
}) {
  const totalMotivosErro = MOTIVOS_ERRO_LIST.reduce(
    (acc, m) => acc + (data.motivosErro[m.key] ?? 0),
    0,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium text-[#202124]">
            Estatísticas &amp; Provas
          </h1>
          <p className="mt-1 text-sm text-[#5f6368]">
            Cruza seu histórico individual com a base compartilhada de provas
            antigas (Matriz de Quadrantes 65% / 500 questões).
          </p>
        </div>
        <Link
          href="/importar"
          className="rounded-lg border border-[#dadce0] bg-white px-3.5 py-2 text-xs font-medium text-[#1a73e8] transition hover:bg-[#e8f0fe]"
        >
          Atualizar respostas / provas
        </Link>
      </div>

      {/* KPIs principais */}
      <section className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#dadce0] bg-white p-5">
          <p className="text-xs font-medium text-[#5f6368]">Suas questões</p>
          <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
            {data.totalRespostas}
          </p>
          <p className="mt-1 text-xs text-[#5f6368]">
            Histórico consolidado individual
          </p>
        </div>

        <div className="rounded-2xl border border-[#dadce0] bg-white p-5">
          <p className="text-xs font-medium text-[#5f6368]">Acerto bruto</p>
          <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
            {data.taxaAcertoGeral}%
          </p>
          <p className="mt-1 text-xs text-[#5f6368]">
            Limiar de corte: 65% (Quadrantes)
          </p>
        </div>

        <div className="rounded-2xl border border-[#dadce0] bg-white p-5">
          <p className="text-xs font-medium text-[#5f6368]">
            Desempenho efetivo (Deff)
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#1a73e8] tabular-nums">
            {data.dEffGeralPct}%
          </p>
          <p className="mt-1 text-xs text-[#5f6368]">
            Ponderado por dificuldade e chutes
          </p>
        </div>

        <div className="rounded-2xl border border-[#dadce0] bg-white p-5">
          <p className="text-xs font-medium text-[#5f6368]">
            Base de provas antigas
          </p>
          <p className="mt-1 text-2xl font-semibold text-[#202124] tabular-nums">
            {data.totalProvasQuestoes}
          </p>
          <p className="mt-1 text-xs text-[#5f6368] tabular-nums">
            {data.bancas.length} banca(s) cadastrada(s)
          </p>
        </div>
      </section>

      {/* Matriz de Quadrantes (65% / 500 questões) */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <h2 className="text-lg font-medium text-[#202124]">
          Matriz de Quadrantes (65% acerto × 500 questões)
        </h2>
        <p className="mt-1 text-xs text-[#5f6368]">
          Classificação das 6 Grandes Áreas cruzando seu volume de treino e sua
          taxa de acerto real.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {data.quadrantes.map((q) => (
            <div
              key={q.grandeArea}
              className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${GA_STYLE[q.grandeArea] ?? ""}`}
                >
                  {q.grandeArea}
                </span>
                <span className="text-xs font-semibold text-[#202124] tabular-nums">
                  {q.pctAcerto}% · {q.totalQuestoes}q
                </span>
              </div>

              <div className="mt-3">
                <span
                  className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${QUADRANTE_STYLE[q.quadrante]}`}
                >
                  {q.labelQuadrante}
                </span>
              </div>

              <div className="mt-3 space-y-1">
                <div className="flex justify-between text-[11px] text-[#5f6368] tabular-nums">
                  <span>Progresso de volume (meta 500q)</span>
                  <span>{Math.min(100, Math.round((q.totalQuestoes / 500) * 100))}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#dadce0]">
                  <div
                    className="h-full rounded-full bg-[#1a73e8]"
                    style={{
                      width: `${Math.min(100, Math.round((q.totalQuestoes / 500) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Motivos de Erro + Evolução Semanal */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
          <h2 className="text-base font-medium text-[#202124]">
            Radiografia de Erros e Chutes
          </h2>
          <p className="mt-1 text-xs text-[#5f6368]">
            Classificação capturada pelos atalhos <code>[1]</code> a{" "}
            <code>[5]</code> do coletor.
          </p>

          {totalMotivosErro === 0 ? (
            <p className="mt-4 text-sm text-[#5f6368]">
              Nenhum erro ou chute registrado ainda.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {MOTIVOS_ERRO_LIST.map((m) => {
                const count = data.motivosErro[m.key] ?? 0;
                const pct =
                  totalMotivosErro > 0
                    ? Math.round((count / totalMotivosErro) * 100)
                    : 0;
                return (
                  <div key={m.key} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#202124]">
                        {m.label}
                      </span>
                      <span className="text-[#5f6368] tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#f1f3f4]">
                      <div
                        className={`h-full rounded-full ${m.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
          <h2 className="text-base font-medium text-[#202124]">
            Evolução Semanal (Últimas 12 semanas)
          </h2>
          <p className="mt-1 text-xs text-[#5f6368]">
            Volume resolvido e percentual de acerto por semana.
          </p>

          {data.evolucaoSemanal.length === 0 ? (
            <p className="mt-4 text-sm text-[#5f6368]">
              Resolva e consolide questões para acompanhar sua curva de
              evolução.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.evolucaoSemanal.map((sem) => (
                <div key={sem.semana} className="space-y-1">
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="font-medium text-[#202124]">
                      Semana de {formatDateBr(sem.semana)}
                    </span>
                    <span className="text-[#5f6368]">
                      {sem.acertos}/{sem.total} ({sem.pctAcerto}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#f1f3f4]">
                    <div
                      className={`h-full rounded-full ${
                        sem.pctAcerto >= 75
                          ? "bg-[#1e8e3e]"
                          : sem.pctAcerto >= 65
                            ? "bg-[#f9ab00]"
                            : "bg-[#d93025]"
                      }`}
                      style={{ width: `${sem.pctAcerto}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Top Incidência na Base Compartilhada de Provas */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-medium text-[#202124]">
              Top Subtemas por Incidência nas Provas Antigas
            </h2>
            <p className="mt-1 text-xs text-[#5f6368]">
              Cruzamento entre o que mais cai nas provas importadas (CSV) e o
              seu acerto atual em cada subtema.
            </p>
          </div>
          {data.bancas.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {data.bancas.slice(0, 8).map((b) => (
                <span
                  key={b.instituicao}
                  className="rounded-full bg-[#f1f3f4] px-2.5 py-1 text-[11px] font-medium text-[#3c4043] tabular-nums"
                >
                  {b.instituicao} ({b.totalQuestoes})
                </span>
              ))}
            </div>
          )}
        </div>

        {data.topIncidencia.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#dadce0] bg-[#f8f9fa] p-6 text-center text-sm text-[#5f6368]">
            Nenhuma prova CSV classificada vinculada ao catálogo ainda. O Admin
            pode importar os CSVs em{" "}
            <Link href="/importar" className="text-[#1a73e8] hover:underline">
              Importar
            </Link>
            .
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-[#dadce0]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#dadce0] bg-[#f8f9fa] text-[#5f6368]">
                <tr>
                  <th className="px-3 py-2.5">Grande Área</th>
                  <th className="px-3 py-2.5">Subtema / Tema Central</th>
                  <th className="px-3 py-2.5 text-right">Incidência</th>
                  <th className="px-3 py-2.5 text-right">Seu desempenho</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dadce0]">
                {data.topIncidencia.map((item) => (
                  <tr key={item.subtemaId} className="hover:bg-[#f8f9fa]">
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${GA_STYLE[item.grandeArea] ?? ""}`}
                      >
                        {item.grandeArea}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <p className="font-medium text-[#202124]">
                        {item.subtemaNome}
                      </p>
                      <p className="text-[11px] text-[#5f6368]">
                        {item.temaCentral}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      <strong className="text-[#202124]">
                        {item.ocorrenciasProvas}q
                      </strong>{" "}
                      <span className="text-[#5f6368]">
                        ({item.pctProvas}%)
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">
                      {item.meuAcertoPct === null ? (
                        <span className="text-[#5f6368]">Não iniciado</span>
                      ) : (
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            item.meuAcertoPct >= 75
                              ? "bg-[#e6f4ea] text-[#137333]"
                              : item.meuAcertoPct >= 65
                                ? "bg-[#fef7e0] text-[#b06000]"
                                : "bg-[#fce8e6] text-[#c5221f]"
                          }`}
                        >
                          {item.meuAcertoPct}% ({item.minhasQuestoes}q)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Top Fraquezas Individuais */}
      {data.topFraquezas.length > 0 && (
        <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
          <h2 className="text-base font-medium text-[#202124]">
            Subtemas com Maior Oportunidade de Ganho (mín. 3 questões)
          </h2>
          <div className="mt-4 divide-y divide-[#dadce0] rounded-xl border border-[#dadce0]">
            {data.topFraquezas.map((f) => (
              <div
                key={f.subtemaId}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-bold uppercase ${GA_STYLE[f.grandeArea] ?? ""}`}
                  >
                    {f.grandeArea}
                  </span>
                  <span className="font-medium text-[#202124]">
                    {f.subtemaNome}
                  </span>
                  <span className="text-[#5f6368]">· {f.temaCentral}</span>
                </div>
                <span className="rounded-full bg-[#fce8e6] px-2.5 py-0.5 font-medium text-[#c5221f] tabular-nums">
                  Deff {f.dEffPct}% · Bruto {f.pctAcerto}% ({f.total}q)
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function formatDateBr(iso: string): string {
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}
