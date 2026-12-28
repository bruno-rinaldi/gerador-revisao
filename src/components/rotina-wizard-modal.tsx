"use client";

import { useEffect, useMemo, useState } from "react";
import type { ProvaAlvoConfig } from "@/lib/algoritmo";
import {
  DIAS_ROTINA_ORDEM,
  PERFIS_ROTINA_PRESETS,
  PRESETS_TURNO_DIA,
  calcularMetaQuestoesSugerida,
  formatarMinutosCurtos,
  gerarCronogramaPersonalizado,
  normalizarAgendaFixa,
  sugerirDataLimiteMateriaNova,
  type CronogramaPersonalizadoResult,
  type DiaSemanaKey,
  type DivisaoRevisaoModo,
  type NivelBaseTeorica,
  type PerfilRotinaId,
  type RitmoEstudoId,
} from "@/lib/rotina-personalizada";

const SUBTITLES = [
  "Passo 1 de 5 · Entendendo seu momento atual",
  "Passo 2 de 5 · Mapeando sua disponibilidade semanal real",
  "Passo 3 de 5 · Ritmo de foco, blocos e meta diária de questões",
  "Passo 4 de 5 · Provas-alvo e marcos do calendário",
  "Passo 5 de 5 · Prévia do seu cronograma personalizado",
] as const;

const STEP_LABELS = [
  "1. Perfil",
  "2. Semana",
  "3. Ritmo",
  "4. Provas",
  "5. Prévia",
] as const;

const PERFIL_ORDER: PerfilRotinaId[] = [
  "internato",
  "plantonista",
  "exclusivo",
  "leve",
];

const BASE_OPTIONS: ReadonlyArray<{
  id: NivelBaseTeorica;
  titulo: string;
  descricao: string;
  tag: string;
}> = [
  {
    id: "construcao",
    titulo: "Base em construção",
    descricao: "Ainda vendo grande parte dos temas pela primeira vez.",
    tag: "Modo Híbrido (1→2→3)",
  },
  {
    id: "intermediaria",
    titulo: "Base já vista (2º ciclo)",
    descricao: "Já estudei boa parte da teoria; quero atacar o que mais cai.",
    tag: "Foco em Incidência",
  },
  {
    id: "reta_final",
    titulo: "Foco em Revisão / Reta Final",
    descricao: "Prioridade em revisão ativa (FSRS), lacunas e provas antigas.",
    tag: "Revisão intensiva (70%+)",
  },
];

const RITMO_OPTIONS: ReadonlyArray<{
  id: RitmoEstudoId;
  titulo: string;
  descricao: string;
}> = [
  {
    id: "sustentavel",
    titulo: "Sustentável",
    descricao: "~14 questões/hora (mais tempo para comentar erros e regras).",
  },
  {
    id: "moderado",
    titulo: "Equilibrado",
    descricao: "~18 questões/hora (padrão ideal entre volume e revisão).",
  },
  {
    id: "intensivo",
    titulo: "Intensivo",
    descricao: "~24 questões/hora (foco em volume alto e velocidade de prova).",
  },
];

interface RotinaWizardModalProps {
  open: boolean;
  onClose: () => void;
  bancasDisponiveis: string[];
  initialConfig: {
    agendaFixa: Record<string, number>;
    minutosPorBloco: 30 | 45 | 50;
    metaQuestoesDia: number;
    pctRevisao: number | null;
    provasAlvo: ProvaAlvoConfig[];
    dataInicioPreparacao: string;
    dataLimiteMateriaNova: string;
    descansoProgressivo: boolean;
  };
  saving: boolean;
  onApply: (result: CronogramaPersonalizadoResult, saveNow: boolean) => void;
}

export function RotinaWizardModal({
  open,
  onClose,
  bancasDisponiveis,
  initialConfig,
  saving,
  onApply,
}: RotinaWizardModalProps) {
  const [step, setStep] = useState(0);
  const [perfil, setPerfil] = useState<PerfilRotinaId>("internato");
  const [baseTeorica, setBaseTeorica] = useState<NivelBaseTeorica>("construcao");
  const [agenda, setAgenda] = useState<Record<DiaSemanaKey, number>>(() =>
    normalizarAgendaFixa(initialConfig.agendaFixa),
  );
  const [minutosPorBloco, setMinutosPorBloco] = useState<30 | 45 | 50>(
    initialConfig.minutosPorBloco,
  );
  const [ritmo, setRitmo] = useState<RitmoEstudoId>("moderado");
  const [metaManual, setMetaManual] = useState<number | null>(null);
  const [divisaoModo, setDivisaoModo] = useState<DivisaoRevisaoModo>(() => {
    if (initialConfig.pctRevisao === 40) return "40";
    if (initialConfig.pctRevisao === 55) return "55";
    if (initialConfig.pctRevisao === 70) return "70";
    return "auto";
  });
  const [descansoProgressivo, setDescansoProgressivo] = useState<boolean>(
    initialConfig.descansoProgressivo,
  );
  const [provasAlvo, setProvasAlvo] = useState<ProvaAlvoConfig[]>(
    initialConfig.provasAlvo,
  );
  const [novaBancaCustom, setNovaBancaCustom] = useState("");
  const [dataInicio, setDataInicio] = useState<string>(
    initialConfig.dataInicioPreparacao,
  );
  const [dataLimiteManual, setDataLimiteManual] = useState<string | null>(
    initialConfig.dataLimiteMateriaNova || null,
  );

  // Fecha com Esc
  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const metaSugerida = useMemo(
    () => calcularMetaQuestoesSugerida(agenda, ritmo),
    [agenda, ritmo],
  );
  const metaExibida = metaManual ?? metaSugerida;

  const dataLimiteSugerida = useMemo(
    () =>
      sugerirDataLimiteMateriaNova(
        provasAlvo,
        initialConfig.dataLimiteMateriaNova || "",
      ),
    [provasAlvo, initialConfig.dataLimiteMateriaNova],
  );
  const dataLimiteExibida = dataLimiteManual ?? dataLimiteSugerida;

  const resultado = useMemo(
    () =>
      gerarCronogramaPersonalizado({
        perfil,
        baseTeorica,
        agendaFixa: agenda,
        minutosPorBloco,
        ritmo,
        metaQuestoesManual: metaManual,
        divisaoModo,
        descansoProgressivo,
        provasAlvo,
        dataInicioPreparacao: dataInicio,
        dataLimiteMateriaNovaManual: dataLimiteManual ?? (dataLimiteSugerida || null),
      }),
    [
      perfil,
      baseTeorica,
      agenda,
      minutosPorBloco,
      ritmo,
      metaManual,
      divisaoModo,
      descansoProgressivo,
      provasAlvo,
      dataInicio,
      dataLimiteManual,
      dataLimiteSugerida,
    ],
  );

  if (!open) return null;

  function selecionarPerfil(nextPerfil: PerfilRotinaId) {
    setPerfil(nextPerfil);
    const preset = PERFIS_ROTINA_PRESETS[nextPerfil];
    setAgenda({ ...preset.agenda });
    setMinutosPorBloco(preset.minutosPorBloco);
    setMetaManual(null);
  }

  function alterarMinutosDia(day: DiaSemanaKey, novoValor: number) {
    const clamped = Math.max(0, Math.min(600, novoValor));
    setAgenda((prev) => ({ ...prev, [day]: clamped }));
  }

  function toggleBanca(nome: string) {
    setProvasAlvo((prev) => {
      const existe = prev.some(
        (p) => p.instituicao.toLowerCase() === nome.toLowerCase(),
      );
      if (existe) {
        return prev.filter(
          (p) => p.instituicao.toLowerCase() !== nome.toLowerCase(),
        );
      }
      return [...prev, { instituicao: nome, peso: 3 }];
    });
  }

  function adicionarBancaCustom() {
    const nome = novaBancaCustom.trim();
    if (!nome) return;
    if (
      provasAlvo.some((p) => p.instituicao.toLowerCase() === nome.toLowerCase())
    ) {
      setNovaBancaCustom("");
      return;
    }
    setProvasAlvo((prev) => [...prev, { instituicao: nome, peso: 3 }]);
    setNovaBancaCustom("");
  }

  const maxMinDia = Math.max(
    240,
    ...DIAS_ROTINA_ORDEM.map((d) => agenda[d.key] ?? 0),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="p18-wizard-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#dadce0] bg-white shadow-2xl">
        {/* Cabeçalho + Stepper */}
        <div className="border-b border-[#dadce0] px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="p18-wizard-title"
                className="text-lg font-semibold text-[#202124]"
              >
                Montar Minha Rotina Personalizada
              </h2>
              <p className="mt-0.5 text-xs text-[#5f6368]">{SUBTITLES[step]}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar assistente"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#dadce0] bg-[#f8f9fa] text-sm text-[#5f6368] transition hover:text-[#202124]"
            >
              ✕
            </button>
          </div>

          <div className="mt-4 grid grid-cols-5 gap-2">
            {STEP_LABELS.map((label, idx) => {
              const isActive = idx === step;
              const isDone = idx < step;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setStep(idx)}
                  className="flex flex-col gap-1.5 text-left"
                >
                  <div
                    className={`h-1 rounded-full transition ${
                      isDone
                        ? "bg-[#1e8e3e]"
                        : isActive
                          ? "bg-[#1a73e8]"
                          : "bg-[#dadce0]"
                    }`}
                  />
                  <span
                    className={`truncate text-[11px] font-semibold ${
                      isActive
                        ? "text-[#1a73e8]"
                        : isDone
                          ? "text-[#137333]"
                          : "text-[#5f6368]"
                    }`}
                  >
                    {label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* PASSO 1: PERFIL E BASE */}
          {step === 0 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[#202124]">
                  Qual opção mais parece com sua rotina atual?
                </h3>
                <p className="mt-0.5 text-xs text-[#5f6368]">
                  Usamos seu perfil como ponto de partida realista para sugerir
                  os horários da semana (você pode ajustar cada dia no próximo
                  passo).
                </p>

                <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                  {PERFIL_ORDER.map((id) => {
                    const p = PERFIS_ROTINA_PRESETS[id];
                    const selected = perfil === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => selecionarPerfil(id)}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          selected
                            ? "border-[#1a73e8] bg-[#e8f0fe]/60 ring-1 ring-[#aecbfa]"
                            : "border-[#dadce0] bg-[#f8f9fa] hover:border-[#1a73e8]"
                        }`}
                      >
                        <div className="text-sm font-semibold text-[#202124]">
                          {p.titulo}
                        </div>
                        <p className="mt-1 text-xs text-[#5f6368]">
                          {p.descricao}
                        </p>
                        <span className="mt-2 inline-block text-[11px] font-semibold text-[#1a73e8]">
                          {p.faixaHorasLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#202124]">
                  Como está sua base teórica para a prova?
                </h3>
                <p className="mt-0.5 text-xs text-[#5f6368]">
                  Define a ordenação de estudos novos e a proporção inicial
                  Revisão × Matéria Nova.
                </p>

                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {BASE_OPTIONS.map((opt) => {
                    const selected = baseTeorica === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setBaseTeorica(opt.id)}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          selected
                            ? "border-[#1a73e8] bg-[#e8f0fe]/60 ring-1 ring-[#aecbfa]"
                            : "border-[#dadce0] bg-[#f8f9fa] hover:border-[#1a73e8]"
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#202124]">
                          {opt.titulo}
                        </div>
                        <p className="mt-1 text-[11px] text-[#5f6368]">
                          {opt.descricao}
                        </p>
                        <span className="mt-2 inline-block text-[11px] font-semibold text-[#1a73e8]">
                          {opt.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* PASSO 2: SEMANA REAL */}
          {step === 1 && (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-[#202124]">
                  Quanto tempo real você tem em cada dia da semana?
                </h3>
                <p className="mt-0.5 text-xs text-[#5f6368]">
                  Clique em um turno rápido ou ajuste em passos de 30 min.
                  Recomendamos manter ao menos 1 dia de folga (0h).
                </p>
              </div>

              <div className="space-y-2">
                {DIAS_ROTINA_ORDEM.map((d) => {
                  const min = agenda[d.key] ?? 0;
                  const blocos = Math.floor(min / minutosPorBloco);
                  return (
                    <div
                      key={d.key}
                      className="flex flex-col gap-2 rounded-xl border border-[#dadce0] bg-[#f8f9fa] px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-[92px]">
                        <div className="text-xs font-semibold text-[#202124]">
                          {d.label}
                        </div>
                        <div
                          className={`text-[11px] font-medium ${
                            d.isDomingo && min > 0
                              ? "text-[#6a1b9a]"
                              : min === 0
                                ? "text-[#5f6368]"
                                : "text-[#1a73e8]"
                          }`}
                        >
                          {d.isDomingo && min > 0
                            ? "Simulado / Prova"
                            : min === 0
                              ? "Descanso"
                              : `${blocos} blocos`}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {PRESETS_TURNO_DIA.map((preset) => {
                          const active = min === preset.minutos;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() =>
                                alterarMinutosDia(d.key, preset.minutos)
                              }
                              className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                                active
                                  ? preset.isFolga
                                    ? "border-[#5f6368] bg-[#5f6368] text-white"
                                    : "border-[#1a73e8] bg-[#1a73e8] text-white"
                                  : "border-[#dadce0] bg-white text-[#5f6368] hover:border-[#1a73e8] hover:text-[#1a73e8]"
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-end gap-1.5 tabular-nums">
                        <button
                          type="button"
                          onClick={() => alterarMinutosDia(d.key, min - 30)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#dadce0] bg-white text-sm font-bold text-[#202124] hover:border-[#1a73e8]"
                          aria-label={`Reduzir 30 min em ${d.label}`}
                        >
                          −
                        </button>
                        <span className="w-14 text-center text-xs font-bold text-[#202124]">
                          {formatarMinutosCurtos(min)}
                        </span>
                        <button
                          type="button"
                          onClick={() => alterarMinutosDia(d.key, min + 30)}
                          className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#dadce0] bg-white text-sm font-bold text-[#202124] hover:border-[#1a73e8]"
                          aria-label={`Aumentar 30 min em ${d.label}`}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#aecbfa] bg-[#e8f0fe] px-3.5 py-2.5 text-xs text-[#174ea6]">
                <div>
                  <strong>Total semanal:</strong>{" "}
                  {resultado.resumo.horasSemanais.toFixed(1)}h ·{" "}
                  <strong>{resultado.resumo.diasAtivos}</strong> dias ativos ·{" "}
                  <strong>{resultado.resumo.blocosEstudoSemana}</strong> blocos
                  de {minutosPorBloco} min
                  {resultado.resumo.temSimuladoDomingo
                    ? " + 1 Simulado (Dom)"
                    : ""}
                </div>
                {resultado.resumo.diasAtivos === 7 ? (
                  <span className="rounded-full border border-[#fdd663] bg-[#fef7e0] px-2.5 py-0.5 text-[11px] font-semibold text-[#b06000]">
                    Sem dia de folga
                  </span>
                ) : (
                  <span className="rounded-full border border-[#a8dab5] bg-[#e6f4ea] px-2.5 py-0.5 text-[11px] font-semibold text-[#137333]">
                    Descanso protegido
                  </span>
                )}
              </div>
            </div>
          )}

          {/* PASSO 3: RITMO E META */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[#202124]">
                  Qual duração de bloco combina mais com sua concentração?
                </h3>
                <p className="mt-0.5 text-xs text-[#5f6368]">
                  O Pomodoro Inteligente e a fila diária em Hoje (/) usarão esse
                  tamanho de bloco.
                </p>

                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      [
                        30,
                        "30 min",
                        "Ideal para rotina picada entre atendimentos ou dias cansativos.",
                      ],
                      [
                        45,
                        "45 min (Recomendado)",
                        "Equilíbrio clínico perfeito para bateria de questões + revisão dos erros.",
                      ],
                      [
                        50,
                        "50 min",
                        "Blocos profundos para janelas longas sem interrupções.",
                      ],
                    ] as const
                  ).map(([val, title, desc]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setMinutosPorBloco(val)}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        minutosPorBloco === val
                          ? "border-[#1a73e8] bg-[#e8f0fe]/60 ring-1 ring-[#aecbfa]"
                          : "border-[#dadce0] bg-[#f8f9fa] hover:border-[#1a73e8]"
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#202124]">
                        {title}
                      </div>
                      <p className="mt-1 text-[11px] text-[#5f6368]">{desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-[#202124]">
                  Ritmo de questões por dia
                </h3>
                <p className="mt-0.5 text-xs text-[#5f6368]">
                  Calculamos sua meta diária automaticamente a partir das suas
                  horas médias nos dias de estudo.
                </p>

                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {RITMO_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setRitmo(opt.id);
                        setMetaManual(null);
                      }}
                      className={`rounded-xl border p-3.5 text-left transition ${
                        ritmo === opt.id
                          ? "border-[#1a73e8] bg-[#e8f0fe]/60 ring-1 ring-[#aecbfa]"
                          : "border-[#dadce0] bg-[#f8f9fa] hover:border-[#1a73e8]"
                      }`}
                    >
                      <div className="text-xs font-semibold text-[#202124]">
                        {opt.titulo}
                      </div>
                      <p className="mt-1 text-[11px] text-[#5f6368]">
                        {opt.descricao}
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col text-xs">
                  <span className="font-medium text-[#5f6368]">
                    Meta diária de questões (sugestão: {metaSugerida})
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    step={5}
                    value={metaExibida}
                    onChange={(e) =>
                      setMetaManual(
                        Math.max(10, Math.min(300, Number(e.target.value) || 50)),
                      )
                    }
                    className="mt-1 rounded-lg border border-[#dadce0] bg-white px-3 py-2 text-sm font-semibold text-[#202124] tabular-nums outline-none focus:border-[#1a73e8]"
                  />
                </label>

                <label className="flex flex-col text-xs">
                  <span className="font-medium text-[#5f6368]">
                    Divisão Revisão × Estudo Novo
                  </span>
                  <select
                    value={divisaoModo}
                    onChange={(e) =>
                      setDivisaoModo(e.target.value as DivisaoRevisaoModo)
                    }
                    className="mt-1 rounded-lg border border-[#dadce0] bg-white px-3 py-2 text-xs font-medium text-[#202124] outline-none focus:border-[#1a73e8]"
                  >
                    <option value="auto">
                      Automática inteligente (ajusta com a proximidade da prova)
                    </option>
                    <option value="40">40% Revisão / 60% Estudo Novo</option>
                    <option value="55">55% Revisão / 45% Estudo Novo</option>
                    <option value="70">70% Revisão / 30% Estudo Novo</option>
                  </select>
                </label>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#202124]">
                <input
                  type="checkbox"
                  checked={descansoProgressivo}
                  onChange={(e) => setDescansoProgressivo(e.target.checked)}
                />
                <span>
                  <strong>Descanso progressivo por terços:</strong> protege seu
                  ritmo no início e ajusta gradualmente na reta final.
                </span>
              </label>
            </div>
          )}

          {/* PASSO 4: PROVAS-ALVO & MARCOS */}
          {step === 3 && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#202124]">
                  Quais bancas você pretende prestar?
                </h3>
                <p className="mt-0.5 text-xs text-[#5f6368]">
                  Toque para selecionar. As provas-alvo definem o peso de
                  incidência (45% da prioridade) e o corte sugerido de matéria
                  nova.
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {bancasDisponiveis.map((banca) => {
                    const selected = provasAlvo.some(
                      (p) => p.instituicao.toLowerCase() === banca.toLowerCase(),
                    );
                    return (
                      <button
                        key={banca}
                        type="button"
                        onClick={() => toggleBanca(banca)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          selected
                            ? "border-[#1a73e8] bg-[#e8f0fe] text-[#1a73e8]"
                            : "border-[#dadce0] bg-[#f8f9fa] text-[#202124] hover:border-[#1a73e8]"
                        }`}
                      >
                        {selected ? "✓ " : "+ "}
                        {banca}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={novaBancaCustom}
                    onChange={(e) => setNovaBancaCustom(e.target.value)}
                    placeholder="Outra banca (opcional)..."
                    className="flex-1 rounded-lg border border-[#dadce0] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#1a73e8]"
                  />
                  <button
                    type="button"
                    onClick={adicionarBancaCustom}
                    className="rounded-lg border border-[#1a73e8] px-3 py-1.5 text-xs font-medium text-[#1a73e8] hover:bg-[#e8f0fe]"
                  >
                    + Adicionar
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#dadce0]">
                {provasAlvo.length === 0 ? (
                  <p className="px-3.5 py-3 text-xs text-[#5f6368]">
                    Nenhuma banca selecionada ainda. Selecione ao menos 1 banca
                    acima para ponderar a incidência.
                  </p>
                ) : (
                  <ul className="divide-y divide-[#dadce0]">
                    {provasAlvo.map((p, idx) => (
                      <li
                        key={p.instituicao}
                        className="grid grid-cols-1 items-center gap-2 px-3 py-2 text-xs sm:grid-cols-[1.2fr_130px_145px_32px]"
                      >
                        <strong className="text-[#202124]">
                          {p.instituicao}
                        </strong>
                        <select
                          value={p.peso}
                          onChange={(e) => {
                            const peso = Number(e.target.value);
                            setProvasAlvo((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, peso } : item,
                              ),
                            );
                          }}
                          className="rounded-lg border border-[#dadce0] bg-white px-2 py-1 text-xs text-[#202124]"
                        >
                          {[5, 4, 3, 2, 1].map((w) => (
                            <option key={w} value={w}>
                              Peso {w} {w === 5 ? "(Alvo #1)" : ""}
                            </option>
                          ))}
                        </select>
                        <input
                          type="date"
                          value={p.dataProva ?? ""}
                          onChange={(e) => {
                            const dataProva = e.target.value;
                            setProvasAlvo((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, dataProva } : item,
                              ),
                            );
                            setDataLimiteManual(null);
                          }}
                          className="rounded-lg border border-[#dadce0] bg-white px-2 py-1 text-xs text-[#202124]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setProvasAlvo((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          aria-label={`Remover ${p.instituicao}`}
                          className="text-right font-bold text-[#c5221f] hover:underline"
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col text-xs">
                  <span className="font-medium text-[#5f6368]">
                    Início da preparação (Simulado de Balizamento)
                  </span>
                  <input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="mt-1 rounded-lg border border-[#dadce0] bg-white px-3 py-2 text-xs text-[#202124]"
                  />
                </label>

                <label className="flex flex-col text-xs">
                  <span className="font-medium text-[#5f6368]">
                    Limite de matéria nova (sugerido: 45d antes da 1ª prova)
                  </span>
                  <input
                    type="date"
                    value={dataLimiteExibida}
                    onChange={(e) => setDataLimiteManual(e.target.value)}
                    className="mt-1 rounded-lg border border-[#dadce0] bg-white px-3 py-2 text-xs text-[#202124]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* PASSO 5: PRÉVIA DO PLANO */}
          {step === 4 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#202124]">
                    Seu Cronograma Personalizado está pronto
                  </h3>
                  <p className="text-xs text-[#5f6368]">
                    Revise a carga semanal, a divisão de blocos e os alertas
                    antes de aplicar na Agenda.
                  </p>
                </div>
                <span className="rounded-full border border-[#a8dab5] bg-[#e6f4ea] px-3 py-1 text-[11px] font-semibold text-[#137333]">
                  Perfil: {PERFIS_ROTINA_PRESETS[perfil].titulo}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                  <div className="text-[11px] text-[#5f6368]">Carga semanal</div>
                  <div className="mt-1 text-lg font-bold text-[#202124] tabular-nums">
                    {resultado.resumo.horasSemanais.toFixed(1)}h
                  </div>
                  <div className="text-[11px] text-[#5f6368]">
                    {resultado.resumo.blocosEstudoSemana} blocos de{" "}
                    {minutosPorBloco}m
                    {resultado.resumo.temSimuladoDomingo ? " + Sim." : ""}
                  </div>
                </div>

                <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                  <div className="text-[11px] text-[#5f6368]">Meta diária</div>
                  <div className="mt-1 text-lg font-bold text-[#202124] tabular-nums">
                    {resultado.config.meta_questoes_dia} q/dia
                  </div>
                  <div className="text-[11px] text-[#5f6368]">
                    Ritmo {ritmo}
                  </div>
                </div>

                <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                  <div className="text-[11px] text-[#5f6368]">
                    Revisão × Novo
                  </div>
                  <div className="mt-1 text-lg font-bold text-[#202124] tabular-nums">
                    {resultado.resumo.pctRevisaoPrevisto}% /{" "}
                    {100 - resultado.resumo.pctRevisaoPrevisto}%
                  </div>
                  <div className="text-[11px] text-[#5f6368]">
                    {resultado.config.pct_revisao === null
                      ? "Ajuste automático ativo"
                      : "Divisão fixa manual"}
                  </div>
                </div>

                <div className="rounded-xl border border-[#dadce0] bg-[#f8f9fa] p-3">
                  <div className="text-[11px] text-[#5f6368]">
                    Ordenação &amp; Corte
                  </div>
                  <div className="mt-1 text-sm font-bold text-[#202124]">
                    {resultado.config.modo_trilha === "hibrido"
                      ? "Híbrido"
                      : "Incidência"}
                  </div>
                  <div className="text-[11px] text-[#5f6368]">
                    {resultado.config.data_limite_materia_nova
                      ? `Novo até ${resultado.config.data_limite_materia_nova}`
                      : "Sem corte definido"}
                  </div>
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-[#202124]">
                  Distribuição semanal prevista (Revisão · Novo · Simulado)
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
                  {DIAS_ROTINA_ORDEM.map((d) => {
                    const min = resultado.config.agenda_fixa[d.key];
                    const hPct = Math.round((min / maxMinDia) * 100);
                    const blocos = Math.floor(min / minutosPorBloco);
                    const isSim = Boolean(d.isDomingo && min > 0);
                    const revBlocos = isSim
                      ? 0
                      : Math.round(
                          blocos * (resultado.resumo.pctRevisaoPrevisto / 100),
                        );
                    const newBlocos = Math.max(0, blocos - revBlocos);
                    const revPct =
                      blocos > 0 ? Math.round((revBlocos / blocos) * hPct) : 0;
                    const newPct = Math.max(0, hPct - revPct);

                    return (
                      <div
                        key={d.key}
                        className={`flex flex-col items-center rounded-xl border px-2 py-2.5 text-center ${
                          isSim
                            ? "border-[#d7aefb] bg-[#f3e8fd]"
                            : "border-[#dadce0] bg-[#f8f9fa]"
                        }`}
                      >
                        <span className="text-xs font-semibold text-[#202124]">
                          {d.curto}
                        </span>
                        <div className="my-1.5 flex h-16 w-6 flex-col justify-end overflow-hidden rounded-md bg-[#dadce0]">
                          {isSim ? (
                            <div
                              className="w-full bg-[#9334e6]"
                              style={{ height: `${hPct}%` }}
                            />
                          ) : (
                            <>
                              {newPct > 0 && (
                                <div
                                  className="w-full bg-[#1a73e8]"
                                  style={{ height: `${newPct}%` }}
                                />
                              )}
                              {revPct > 0 && (
                                <div
                                  className="w-full bg-[#ea4335]"
                                  style={{ height: `${revPct}%` }}
                                />
                              )}
                            </>
                          )}
                        </div>
                        <span className="text-xs font-bold text-[#202124] tabular-nums">
                          {formatarMinutosCurtos(min)}
                        </span>
                        <span className="text-[10px] text-[#5f6368]">
                          {isSim
                            ? "Simulado"
                            : blocos === 0
                              ? "Folga"
                              : `${revBlocos}R · ${newBlocos}N`}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                {resultado.alertas.map((alerta) => (
                  <div
                    key={alerta.codigo}
                    className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                      alerta.tipo === "ok"
                        ? "border-[#a8dab5] bg-[#e6f4ea] text-[#137333]"
                        : "border-[#fdd663] bg-[#fef7e0] text-[#b06000]"
                    }`}
                  >
                    {alerta.mensagem}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Rodapé com navegação */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dadce0] bg-white px-6 py-3.5">
          <button
            type="button"
            disabled={step === 0 || saving}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="rounded-lg border border-[#dadce0] bg-white px-4 py-2 text-xs font-semibold text-[#202124] transition hover:border-[#1a73e8] hover:text-[#1a73e8] disabled:opacity-45"
          >
            ← Voltar
          </button>

          <div className="flex flex-wrap gap-2">
            {step < 4 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(4, s + 1))}
                className="rounded-lg bg-[#1a73e8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1557b0]"
              >
                Continuar →
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onApply(resultado, false)}
                  className="rounded-lg border border-[#dadce0] bg-white px-4 py-2 text-xs font-semibold text-[#202124] transition hover:border-[#1a73e8] hover:text-[#1a73e8] disabled:opacity-50"
                >
                  Aplicar na Agenda (revisar)
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onApply(resultado, true)}
                  className="rounded-lg bg-[#137333] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0f5c28] disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "✓ Aplicar e Salvar Agora"}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
