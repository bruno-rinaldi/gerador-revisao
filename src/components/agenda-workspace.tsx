"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { salvarConfigAgendaAction } from "@/app/(workspace)/agenda/actions";
import { RotinaWizardModal } from "@/components/rotina-wizard-modal";
import { montarProjecao28DiasDeBase } from "@/lib/agenda-projection";
import type { PainelAgendaData } from "@/lib/agenda-service";
import type { ModoTrilha, ProvaAlvoConfig } from "@/lib/algoritmo";
import type { CronogramaPersonalizadoResult } from "@/lib/rotina-personalizada";

const DIAS_SEMANA = [
  { key: "dom", label: "Dom" },
  { key: "seg", label: "Seg" },
  { key: "ter", label: "Ter" },
  { key: "qua", label: "Qua" },
  { key: "qui", label: "Qui" },
  { key: "sex", label: "Sex" },
  { key: "sab", label: "Sáb" },
] as const;

const GA_STYLE: Record<string, string> = {
  "Clínica Médica": "bg-[#e8f0fe] text-[#174ea6] border-[#aecbfa]",
  Cirurgia: "bg-[#fce8e6] text-[#a50e0e] border-[#f6aea9]",
  "Ginecologia e Obstetrícia": "bg-[#fce4ec] text-[#ad1457] border-[#f48fb1]",
  Pediatria: "bg-[#e6f4ea] text-[#137333] border-[#a8dab5]",
  "Medicina Preventiva": "bg-[#fef7e0] text-[#b06000] border-[#fdd663]",
  Outros: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
  Simulado: "bg-[#f3e8fd] text-[#6a1b9a] border-[#d7aefb]",
};

const PERFIS_SEMANA: Record<
  "padrao" | "leve" | "sprint",
  { label: string; agenda: Record<string, number> }
> = {
  padrao: {
    label: "Semana Padrão (18h + Dom Simulado)",
    agenda: { dom: 180, seg: 180, ter: 180, qua: 180, qui: 180, sex: 180, sab: 0 },
  },
  leve: {
    label: "Semana Leve / Atípica (12h)",
    agenda: { dom: 180, seg: 135, ter: 0, qua: 135, qui: 0, sex: 135, sab: 135 },
  },
  sprint: {
    label: "Sprint Reta Final (30h)",
    agenda: { dom: 180, seg: 270, ter: 270, qua: 270, qui: 270, sex: 270, sab: 270 },
  },
};

export function AgendaWorkspace({ painel }: { painel: PainelAgendaData }) {
  const router = useRouter();
  const [modoTrilha, setModoTrilha] = useState<ModoTrilha>(
    painel.config.modoTrilha,
  );
  const [minutosPorBloco, setMinutosPorBloco] = useState<30 | 45 | 50>(
    painel.config.minutosPorBloco,
  );
  const [metaQuestoesDia, setMetaQuestoesDia] = useState<number>(
    painel.config.metaQuestoesDia,
  );
  const [dataInicioPreparacao, setDataInicioPreparacao] = useState<string>(
    painel.config.dataInicioPreparacao,
  );
  const [dataLimiteMateriaNova, setDataLimiteMateriaNova] = useState<string>(
    painel.config.dataLimiteMateriaNova,
  );
  const [descansoProgressivo, setDescansoProgressivo] = useState<boolean>(
    painel.config.descansoProgressivo,
  );
  const [usarSugestao, setUsarSugestao] = useState<boolean>(
    painel.config.pctRevisao === null,
  );
  const [pctRevisao, setPctRevisao] = useState<number>(
    painel.config.pctRevisao ?? painel.sugestaoDivisao.pctRevisao,
  );
  const [agendaFixa, setAgendaFixa] = useState<Record<string, number>>(() => ({
    dom: painel.config.agendaFixa.dom ?? 180,
    seg: painel.config.agendaFixa.seg ?? 180,
    ter: painel.config.agendaFixa.ter ?? 180,
    qua: painel.config.agendaFixa.qua ?? 180,
    qui: painel.config.agendaFixa.qui ?? 180,
    sex: painel.config.agendaFixa.sex ?? 180,
    sab: painel.config.agendaFixa.sab ?? 0,
  }));
  const [provasAlvo, setProvasAlvo] = useState<ProvaAlvoConfig[]>(
    painel.config.provasAlvo,
  );
  const [novaInst, setNovaInst] = useState("");
  const [novoPeso, setNovoPeso] = useState(3);
  const [novaData, setNovaData] = useState("");
  const [cadernosText, setCadernosText] = useState(
    painel.config.cadernosIgnorados.join(", "),
  );
  const [semanaAtiva, setSemanaAtiva] = useState(0);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [message, setMessage] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const totalMinSemana = Object.values(agendaFixa).reduce(
    (acc, v) => acc + (Number.isFinite(v) ? v : 0),
    0,
  );
  const horasSemanaAtual = (totalMinSemana / 60).toFixed(1);

  function addProvaAlvo() {
    const inst = novaInst.trim();
    if (!inst) return;
    if (
      provasAlvo.some(
        (p) => p.instituicao.toLowerCase() === inst.toLowerCase(),
      )
    ) {
      return;
    }
    setProvasAlvo((prev) => [
      ...prev,
      {
        instituicao: inst,
        peso: novoPeso,
        ...(novaData ? { dataProva: novaData } : {}),
      },
    ]);
    setNovaInst("");
    setNovaData("");
  }

  function removeProvaAlvo(inst: string) {
    setProvasAlvo((prev) => prev.filter((p) => p.instituicao !== inst));
  }

  function handleApplyRotina(
    result: CronogramaPersonalizadoResult,
    saveNow: boolean,
  ) {
    const cfg = result.config;
    setAgendaFixa({ ...cfg.agenda_fixa });
    setMinutosPorBloco(cfg.minutos_por_bloco);
    setMetaQuestoesDia(cfg.meta_questoes_dia);
    setModoTrilha(cfg.modo_trilha);
    setUsarSugestao(cfg.pct_revisao === null);
    setPctRevisao(cfg.pct_revisao ?? painel.sugestaoDivisao.pctRevisao);
    setProvasAlvo(cfg.provas_alvo);
    setDataInicioPreparacao(cfg.data_inicio_preparacao);
    setDataLimiteMateriaNova(cfg.data_limite_materia_nova);
    setDescansoProgressivo(cfg.descanso_progressivo);

    if (!saveNow) {
      setWizardOpen(false);
      setMessage({
        type: "ok",
        text: "Cronograma personalizado aplicado no formulário! Revise a projeção abaixo e clique em Salvar Configurações quando quiser confirmar.",
      });
      return;
    }

    const cadernos = cadernosText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    startTransition(async () => {
      const res = await salvarConfigAgendaAction({
        modo_trilha: cfg.modo_trilha,
        pct_revisao: cfg.pct_revisao,
        provas_alvo: cfg.provas_alvo.map((p) => ({
          instituicao: p.instituicao,
          peso: p.peso,
          dataProva: p.dataProva ?? "",
        })),
        agenda_fixa: cfg.agenda_fixa,
        cadernos_ignorados: cadernos,
        minutos_por_bloco: cfg.minutos_por_bloco,
        meta_questoes_dia: cfg.meta_questoes_dia,
        data_inicio_preparacao: cfg.data_inicio_preparacao,
        data_limite_materia_nova: cfg.data_limite_materia_nova,
        descanso_progressivo: cfg.descanso_progressivo,
      });

      if (!res.ok) {
        setMessage({
          type: "err",
          text: res.error ?? "Erro ao salvar rotina personalizada.",
        });
        return;
      }
      setWizardOpen(false);
      setMessage({
        type: "ok",
        text: "Rotina personalizada salva! Sua projeção de 28 dias e a fila de Hoje (/) foram atualizadas.",
      });
      router.refresh();
    });
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const cadernos = cadernosText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    startTransition(async () => {
      const res = await salvarConfigAgendaAction({
        modo_trilha: modoTrilha,
        pct_revisao: usarSugestao ? null : pctRevisao,
        provas_alvo: provasAlvo.map((p) => ({
          instituicao: p.instituicao,
          peso: p.peso,
          dataProva: p.dataProva ?? "",
        })),
        agenda_fixa: agendaFixa,
        cadernos_ignorados: cadernos,
        minutos_por_bloco: minutosPorBloco,
        meta_questoes_dia: metaQuestoesDia,
        data_inicio_preparacao: dataInicioPreparacao,
        data_limite_materia_nova: dataLimiteMateriaNova,
        descanso_progressivo: descansoProgressivo,
      });

      if (!res.ok) {
        setMessage({
          type: "err",
          text: res.error ?? "Erro ao salvar configurações.",
        });
        return;
      }
      setMessage({
        type: "ok",
        text: res.success ?? "Configurações salvas com sucesso.",
      });
      router.refresh();
    });
  }

  const pctRevisaoEfetivo = usarSugestao
    ? painel.sugestaoDivisao.pctRevisao
    : pctRevisao;

  // Recalcula instantaneamente a projeção de 28 dias ao trocar tipo de semana,
  // minutos disponíveis por dia, tamanho do bloco ou marcos de preparação.
  const dias28Atuais = useMemo(
    () =>
      montarProjecao28DiasDeBase({
        base: painel.projecaoBase,
        agendaFixa,
        pctRevisao: pctRevisaoEfetivo,
        minutosPorBloco,
        dataInicioPreparacao: dataInicioPreparacao || null,
        dataLimiteMateriaNova: dataLimiteMateriaNova || null,
      }),
    [
      painel.projecaoBase,
      agendaFixa,
      pctRevisaoEfetivo,
      minutosPorBloco,
      dataInicioPreparacao,
      dataLimiteMateriaNova,
    ],
  );

  const perfilAtivo = (
    Object.keys(PERFIS_SEMANA) as Array<keyof typeof PERFIS_SEMANA>
  ).find((key) =>
    DIAS_SEMANA.every(
      (d) => (agendaFixa[d.key] ?? 0) === PERFIS_SEMANA[key].agenda[d.key],
    ),
  );

  const temAlteracaoNaoSalva =
    DIAS_SEMANA.some(
      (d) => (agendaFixa[d.key] ?? 0) !== (painel.config.agendaFixa[d.key] ?? 0),
    ) ||
    minutosPorBloco !== painel.config.minutosPorBloco ||
    pctRevisaoEfetivo !==
      (painel.config.pctRevisao ?? painel.sugestaoDivisao.pctRevisao) ||
    dataInicioPreparacao !== painel.config.dataInicioPreparacao ||
    dataLimiteMateriaNova !== painel.config.dataLimiteMateriaNova;

  const semanas = [0, 1, 2, 3].map((idx) =>
    dias28Atuais.slice(idx * 7, idx * 7 + 7),
  );
  const diasDaSemanaAtual = semanas[semanaAtiva] ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-medium text-[#202124]">
            Agenda &amp; Cronograma (28 dias)
          </h1>
          <p className="mt-1 text-sm text-[#5f6368]">
            Configure suas provas-alvo, disponibilidade semanal e divisão
            Revisão × Estudo Novo. Tudo é individual para sua conta.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="rounded-lg border border-[#aecbfa] bg-[#e8f0fe] px-4 py-2 text-xs font-semibold text-[#1a73e8] transition hover:bg-[#d2e3fc] sm:text-sm"
          >
            Montar minha rotina
          </button>
          <a
            href="/api/agenda/ics"
            className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1557b0] sm:text-sm"
          >
            Exportar .ICS (Google Calendar)
          </a>
        </div>
      </div>

      {/* Banner de entrada do Assistente de Rotina Personalizada (P18) */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#aecbfa] bg-[#e8f0fe]/40 px-5 py-4">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-[#202124]">
              Assistente de Rotina Personalizada
            </h2>
            <span className="rounded-full border border-[#aecbfa] bg-[#e8f0fe] px-2.5 py-0.5 text-[11px] font-semibold text-[#1a73e8]">
              5 passos · ~1 min
            </span>
          </div>
          <p className="mt-1 text-xs text-[#5f6368]">
            Responda sobre seu internato, plantões, ritmo de foco e provas-alvo
            para montar automaticamente sua semana, tamanho de bloco, meta
            diária de questões e corte de matéria nova.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setWizardOpen(true)}
          className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1557b0]"
        >
          Iniciar questionário →
        </button>
      </section>

      <RotinaWizardModal
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        bancasDisponiveis={painel.bancasDisponiveis}
        initialConfig={{
          agendaFixa,
          minutosPorBloco,
          metaQuestoesDia,
          pctRevisao: usarSugestao ? null : pctRevisao,
          provasAlvo,
          dataInicioPreparacao,
          dataLimiteMateriaNova,
          descansoProgressivo,
        }}
        saving={pending}
        onApply={handleApplyRotina}
      />

      {/* Formulário de Configuração */}
      <form
        onSubmit={handleSave}
        className="space-y-6 rounded-2xl border border-[#dadce0] bg-white p-6"
      >
        {/* 1. Agenda Fixa Semanal */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-medium text-[#202124]">
              1. Agenda Fixa Semanal &amp; Perfis de Semana Atípica
            </h2>
            <span className="rounded-full bg-[#e8f0fe] px-3 py-1 text-xs font-medium text-[#1a73e8] tabular-nums">
              {horasSemanaAtual} h/semana · blocos de {minutosPorBloco} min
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[#5f6368]">
            Use <code>0</code> nos dias de descanso. Domingos com tempo &gt; 0
            são reservados automaticamente para <strong>Simulado / Prova na íntegra</strong>.
          </p>

          {/* Perfis rápidos de 1 clique (Semana Atípica) */}
          <div className="mt-3 flex flex-wrap gap-2">
            {(Object.keys(PERFIS_SEMANA) as Array<keyof typeof PERFIS_SEMANA>).map(
              (key) => {
                const isSelected = perfilAtivo === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setAgendaFixa({ ...PERFIS_SEMANA[key].agenda })
                    }
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                      isSelected
                        ? "border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]"
                        : "border-[#dadce0] bg-[#f8f9fa] text-[#202124] hover:border-[#1a73e8] hover:bg-[#e8f0fe] hover:text-[#1a73e8]"
                    }`}
                  >
                    {PERFIS_SEMANA[key].label}
                  </button>
                );
              },
            )}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-7">
            {DIAS_SEMANA.map((d) => (
              <label
                key={d.key}
                className="flex flex-col rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3"
              >
                <span className="text-xs font-medium text-[#5f6368]">
                  {d.label}
                  {d.key === "dom" ? " (Sim.)" : ""}
                </span>
                <input
                  type="number"
                  min={0}
                  max={720}
                  step={15}
                  value={agendaFixa[d.key] ?? 0}
                  onChange={(e) =>
                    setAgendaFixa((prev) => ({
                      ...prev,
                      [d.key]: Math.max(0, Math.min(720, Number(e.target.value) || 0)),
                    }))
                  }
                  className="mt-1.5 w-full rounded-lg border border-[#dadce0] bg-white px-2 py-1.5 text-sm font-semibold text-[#202124] tabular-nums outline-none focus:border-[#1a73e8]"
                />
                <span className="mt-1 text-[10px] text-[#5f6368] tabular-nums">
                  {d.key === "dom" && (agendaFixa[d.key] ?? 0) > 0
                    ? "Simulado"
                    : `${Math.floor((agendaFixa[d.key] ?? 0) / minutosPorBloco)} blocos`}
                </span>
              </label>
            ))}
          </div>

          {/* Blocos clínicos + Meta diária + Marcos da Preparação */}
          <div className="mt-4 grid gap-3 border-t border-[#f1f3f4] pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col text-xs">
              <span className="font-medium text-[#5f6368]">
                Bloco clínico (min)
              </span>
              <select
                value={minutosPorBloco}
                onChange={(e) =>
                  setMinutosPorBloco(Number(e.target.value) as 30 | 45 | 50)
                }
                className="mt-1 rounded-lg border border-[#dadce0] bg-white px-2.5 py-2 text-xs font-medium text-[#202124]"
              >
                <option value={30}>30 min (curto)</option>
                <option value={45}>45 min (clínico recomendado)</option>
                <option value={50}>50 min (aprofundado)</option>
              </select>
            </label>

            <label className="flex flex-col text-xs">
              <span className="font-medium text-[#5f6368]">
                Meta diária de questões
              </span>
              <input
                type="number"
                min={10}
                max={300}
                value={metaQuestoesDia}
                onChange={(e) =>
                  setMetaQuestoesDia(
                    Math.max(10, Math.min(300, Number(e.target.value) || 50)),
                  )
                }
                className="mt-1 rounded-lg border border-[#dadce0] bg-white px-2.5 py-2 text-xs font-semibold text-[#202124] tabular-nums"
              />
            </label>

            <label className="flex flex-col text-xs">
              <span className="font-medium text-[#5f6368]">
                Início (Simulado Balizamento)
              </span>
              <input
                type="date"
                value={dataInicioPreparacao}
                onChange={(e) => setDataInicioPreparacao(e.target.value)}
                className="mt-1 rounded-lg border border-[#dadce0] bg-white px-2.5 py-2 text-xs text-[#202124]"
              />
            </label>

            <label className="flex flex-col text-xs">
              <span className="font-medium text-[#5f6368]">
                Limite matéria nova (ex.: 18/09)
              </span>
              <input
                type="date"
                value={dataLimiteMateriaNova}
                onChange={(e) => setDataLimiteMateriaNova(e.target.value)}
                className="mt-1 rounded-lg border border-[#dadce0] bg-white px-2.5 py-2 text-xs text-[#202124]"
              />
            </label>
          </div>

          <label className="mt-3 flex items-center gap-2 text-xs text-[#202124]">
            <input
              type="checkbox"
              checked={descansoProgressivo}
              onChange={(e) => setDescansoProgressivo(e.target.checked)}
            />
            Ativar regime de descanso progressivo por terços da preparação
          </label>

          {painel.regimeDescanso && (
            <div className="mt-2 rounded-xl border border-[#fdd663] bg-[#fef7e0] px-3.5 py-2 text-xs font-medium text-[#b06000]">
              {painel.regimeDescanso.descricao}
            </div>
          )}
        </div>

        {/* 2. Divisão Revisão x Estudo Novo + Modo da Trilha */}
        <div className="grid gap-6 border-t border-[#dadce0] pt-5 lg:grid-cols-2">
          <div>
            <h2 className="text-base font-medium text-[#202124]">
              2. Divisão Revisão × Estudo Novo
            </h2>
            <p className="mt-1 rounded-xl border border-[#aecbfa] bg-[#e8f0fe] px-3 py-2 text-xs text-[#174ea6]">
              {painel.sugestaoDivisao.justificativa}
            </p>

            <label className="mt-3 flex items-center gap-2 text-xs font-medium text-[#202124]">
              <input
                type="checkbox"
                checked={usarSugestao}
                onChange={(e) => {
                  setUsarSugestao(e.target.checked);
                  if (e.target.checked) {
                    setPctRevisao(painel.sugestaoDivisao.pctRevisao);
                  }
                }}
              />
              Usar sugestão automática inteligente
            </label>

            <div className="mt-3 space-y-1">
              <div className="flex justify-between text-xs font-medium tabular-nums">
                <span className="text-[#c5221f]">
                  Revisão: {usarSugestao ? painel.sugestaoDivisao.pctRevisao : pctRevisao}%
                </span>
                <span className="text-[#1a73e8]">
                  Estudo novo:{" "}
                  {100 - (usarSugestao ? painel.sugestaoDivisao.pctRevisao : pctRevisao)}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={85}
                step={5}
                disabled={usarSugestao}
                value={usarSugestao ? painel.sugestaoDivisao.pctRevisao : pctRevisao}
                onChange={(e) => setPctRevisao(Number(e.target.value))}
                className="w-full accent-[#1a73e8] disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <h2 className="text-base font-medium text-[#202124]">
              3. Modo de Ordenação (Estudo Novo)
            </h2>
            <div className="mt-3 space-y-2">
              {(
                [
                  [
                    "hibrido",
                    "Híbrido (Recomendado)",
                    "Complexidade 1 → 2 → 3 desempatada pela incidência nas suas provas.",
                  ],
                  [
                    "incidencia",
                    "Foco em Incidência",
                    "Prioriza o que mais cai nas provas-alvo independente do nível.",
                  ],
                  [
                    "trilha",
                    "Ordem do Cronograma",
                    "Segue a ordem pedagógica sequencial do catálogo oficial.",
                  ],
                ] as const
              ).map(([value, title, desc]) => (
                <label
                  key={value}
                  className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                    modoTrilha === value
                      ? "border-[#1a73e8] bg-[#e8f0fe]/40"
                      : "border-[#dadce0] bg-[#f8f9fa]"
                  }`}
                >
                  <input
                    type="radio"
                    name="modo_trilha"
                    checked={modoTrilha === value}
                    onChange={() => setModoTrilha(value)}
                    className="mt-0.5"
                  />
                  <div>
                    <p className="text-xs font-semibold text-[#202124]">
                      {title}
                    </p>
                    <p className="text-[11px] text-[#5f6368]">{desc}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* 4. Provas-alvo e Cadernos Ignorados */}
        <div className="grid gap-6 border-t border-[#dadce0] pt-5 lg:grid-cols-2">
          <div>
            <h2 className="text-base font-medium text-[#202124]">
              4. Provas-alvo &amp; Pesos
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Define os pesos na incidência (45% do score) e a contagem
              regressiva da fase de preparação.
            </p>

            <div className="mt-3 flex flex-wrap gap-2">
              <input
                type="text"
                list="bancas-list"
                value={novaInst}
                onChange={(e) => setNovaInst(e.target.value)}
                placeholder="Ex.: PSU-MG, IPSEMG, ENARE..."
                className="min-w-[150px] flex-1 rounded-lg border border-[#dadce0] px-3 py-1.5 text-xs outline-none focus:border-[#1a73e8]"
              />
              <datalist id="bancas-list">
                {painel.bancasDisponiveis.map((b) => (
                  <option key={b} value={b} />
                ))}
              </datalist>

              <select
                value={novoPeso}
                onChange={(e) => setNovoPeso(Number(e.target.value))}
                className="rounded-lg border border-[#dadce0] px-2 py-1.5 text-xs"
              >
                {[1, 2, 3, 4, 5].map((p) => (
                  <option key={p} value={p}>
                    Peso {p}
                  </option>
                ))}
              </select>

              <input
                type="date"
                value={novaData}
                onChange={(e) => setNovaData(e.target.value)}
                className="rounded-lg border border-[#dadce0] px-2 py-1.5 text-xs"
              />

              <button
                type="button"
                onClick={addProvaAlvo}
                className="rounded-lg border border-[#1a73e8] px-3 py-1.5 text-xs font-medium text-[#1a73e8] hover:bg-[#e8f0fe]"
              >
                + Adicionar
              </button>
            </div>

            {provasAlvo.length > 0 && (
              <ul className="mt-3 divide-y divide-[#dadce0] rounded-xl border border-[#dadce0]">
                {provasAlvo.map((p) => (
                  <li
                    key={p.instituicao}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <div>
                      <strong className="text-[#202124]">
                        {p.instituicao}
                      </strong>{" "}
                      <span className="text-[#5f6368]">
                        · Peso {p.peso}
                        {p.dataProva ? ` · ${p.dataProva}` : ""}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeProvaAlvo(p.instituicao)}
                      className="text-[#c5221f] hover:underline"
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h2 className="text-base font-medium text-[#202124]">
              5. Cadernos Ignorados na Importação
            </h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Nomes separados por vírgula (segunda barreira além do filtro do
              coletor).
            </p>
            <input
              type="text"
              value={cadernosText}
              onChange={(e) => setCadernosText(e.target.value)}
              placeholder="mel"
              className="mt-3 w-full rounded-lg border border-[#dadce0] px-3 py-2 text-sm outline-none focus:border-[#1a73e8]"
            />
          </div>
        </div>

        {message && (
          <div
            className={`rounded-xl border p-3 text-sm ${
              message.type === "ok"
                ? "border-[#1e8e3e]/30 bg-[#e6f4ea] text-[#137333]"
                : "border-[#d93025]/30 bg-[#fce8e6] text-[#c5221f]"
            }`}
          >
            {message.text}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-[#1a73e8] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#1557b0] disabled:opacity-50"
          >
            {pending ? "Salvando..." : "Salvar configurações"}
          </button>
        </div>
      </form>

      {/* Projeção Adaptativa 28 Dias */}
      <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-medium text-[#202124]">
                Projeção Adaptativa (Próximos 28 dias)
              </h2>
              {temAlteracaoNaoSalva && (
                <span className="rounded-full bg-[#fef7e0] px-2.5 py-0.5 text-[11px] font-medium text-[#b06000]">
                  Prévia atualizada · salve para gravar
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#5f6368]">
              Distribuição automática dos blocos ({minutosPorBloco} min)
              adaptada ao tempo disponível em cada dia da semana.
            </p>
          </div>
          <div className="flex gap-1.5">
            {[0, 1, 2, 3].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSemanaAtiva(idx)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  semanaAtiva === idx
                    ? "bg-[#e8f0fe] text-[#1a73e8]"
                    : "border border-[#dadce0] bg-white text-[#5f6368] hover:bg-[#f1f3f4]"
                }`}
              >
                Semana {idx + 1}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          {diasDaSemanaAtual.map((dia) => (
            <div
              key={dia.dataIso}
              className="flex flex-col rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3"
            >
              <div className="flex items-center justify-between border-b border-[#dadce0] pb-2">
                <div>
                  <p className="text-xs font-semibold text-[#202124]">
                    {dia.diaSemanaLabel}
                  </p>
                  <p className="text-[11px] text-[#5f6368] tabular-nums">
                    {dia.dataIso.slice(8, 10)}/{dia.dataIso.slice(5, 7)}
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[#5f6368] tabular-nums">
                  {dia.minutosDisponiveis}m
                </span>
              </div>

              {dia.blocos.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-[#5f6368]">
                  Descanso
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {dia.blocos.map((b, i) => (
                    <li
                      key={`${dia.dataIso}-${b.subtemaSlug}-${i}`}
                      className="rounded-lg border border-[#dadce0] bg-white p-2"
                    >
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${GA_STYLE[b.grandeArea] ?? ""}`}
                      >
                        {b.grandeArea}
                      </span>
                      <p className="mt-1 text-[11px] font-semibold leading-snug text-[#202124]">
                        {b.subtemaNome}
                      </p>
                      <p className="mt-0.5 text-[10px] text-[#5f6368]">
                        {b.temaCentral} ·{" "}
                        {b.tipo === "simulado"
                          ? "Simulado"
                          : b.tipo === "revisao"
                            ? "Revisão"
                            : "Novo"}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
