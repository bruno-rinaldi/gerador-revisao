// ==UserScript==
// @name         MedTracker - Leitura Passiva (PC + Celular)
// @namespace    http://tampermonkey.net/
// @version      2.7-rt
// @description  Captura passiva BFF com parse [$$], fallback de is_main raso, correção de data 0-12-31, filtro Mel, sync tempo real e botão MT arrastável
// @match        https://*.estrategia.com/*
// @grant        GM_xmlhttpRequest
// @connect      127.0.0.1
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // 1. CONFIGURAÇÃO
    const REGEX_RESPOSTA_INDIVIDUAL = /\/bff\/questions\/(\d+)\/answer(?:[?#]|$)/;
    const REGEX_CADERNO_QUESTOES = /\/bff\/questions\/notebooks\/([a-f0-9-]{8,})\/questions(?:[?#]|$)/i;
    const REGEX_CADERNO_INFO = /\/bff\/questions\/notebooks\/([a-f0-9-]{8,})(?:[?#]|$)/i;
    const REGEX_PASTAS = /\/bff\/questions\/folders\/(.+?)(?:[?#]|$)/i;
    const PASTAS_IGNORADAS = ['mel'];

    const STORAGE_KEY = 'medtracker_respostas';
    const IGNORED_LISTS_KEY = 'medtracker_listas_ignoradas';
    const IGNORED_FOLDERS_KEY = 'medtracker_pastas_ignoradas';
    const UI_POS_KEY = 'medtracker_ui_pos';

    const MEDTRACKER_URL = 'http://127.0.0.1:8765/api/importar';
    const MARGIN_PX = 8;
    const DRAG_THRESHOLD_PX = 5;

    const cacheMetadados = new Map();
    const cacheCadernos = new Map();
    const debugBuffer = new Map();
    const enviadasTempoReal = new Set();
    let cadernoDaRota = { id: null, rota: null };
    let alvoAtivo = null; // { id_questao, data }
    let menuAberto = false;
    let fabSize = { w: 58, h: 32 };
    let suprimirClickFab = false;

    // ENVIO EM TEMPO REAL PARA O PAINEL LOCAL
    function enviarParaMedTracker(registros, forcar = false) {
  const arr = Array.isArray(registros) ? registros : [registros];
  const filtrados = arr.filter(r => {
    if (!r || !r.id_questao) return false;
    const chave = `${r.id_questao}|${r.data}|${Boolean(r.acertou)}|${r.motivo || ''}`;
    if (!forcar && enviadasTempoReal.has(chave)) return false;
    enviadasTempoReal.add(chave);
    return true;
  });
  if (filtrados.length === 0) return;

  const bodyStr = JSON.stringify(filtrados);
  if (typeof GM_xmlhttpRequest === 'function') {
    GM_xmlhttpRequest({
      method: 'POST',
      url: MEDTRACKER_URL,
      headers: { 'Content-Type': 'application/json' },
      data: bodyStr,
      timeout: 4000,
      onload: r => console.log('[MT sync GM]', r.status),
      onerror: e => console.warn('[MT sync GM err]', e)
    });
    return;
  }

  fetch(MEDTRACKER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: bodyStr
  }).then(r => console.log('[MT sync fetch]', r.status))
    .catch(e => console.warn('[MT sync fetch err]', e));
}

    // 2. INTERCEPTAÇÃO PASSIVA (Fetch + XMLHttpRequest)
    const originalFetch = window.fetch;
    window.fetch = async function(...args) {
        const response = await originalFetch.apply(this, args);
        try {
            if (!response.ok) return response;
            const req = args[0];
            const url = typeof req === 'string' ? req : (req && req.url) ? req.url : String(req || '');
            if (url.includes('/bff/questions/')) {
                const clone = response.clone();
                clone.json().then(data => rotearPayload(url, data)).catch(() => {});
            }
        } catch (_) {}
        return response;
    };

    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;

    XMLHttpRequest.prototype.open = function(method, url, ...rest) {
        this._mtUrl = String(url || '');
        return originalOpen.apply(this, [method, url, ...rest]);
    };

    XMLHttpRequest.prototype.send = function(...args) {
        this.addEventListener('load', function() {
            if (this.status < 200 || this.status >= 300) return;
            if (!this._mtUrl || !this._mtUrl.includes('/bff/questions/')) return;
            try {
                let data = null;
                if (this.responseType === 'json') {
                    data = this.response;
                } else if (this.responseText) {
                    data = JSON.parse(this.responseText);
                }
                if (data) rotearPayload(this._mtUrl, data);
            } catch (_) {}
        });
        return originalSend.apply(this, args);
    };

    // 3. AUXILIARES DE DATA, DIFICULDADE E PARSE [$$]
    function dataLocalHoje() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function dataEhInvalida(dataStr) {
        if (!dataStr || typeof dataStr !== 'string') return true;
        const trimmed = dataStr.trim();
        if (!trimmed || /^0{1,4}-/.test(trimmed)) return true;
        const m = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return true;
        const ano = Number(m[1]);
        return !Number.isFinite(ano) || ano < 2020;
    }

    function parsearDataResposta(valor) {
        if (!valor || typeof valor !== 'string') {
            return { data: dataLocalHoje(), data_origem: 'fallback_hoje' };
        }
        const trimmed = valor.trim();
        if (!trimmed || /^0{1,4}-/.test(trimmed)) {
            return { data: dataLocalHoje(), data_origem: 'fallback_hoje' };
        }
        const d = new Date(trimmed);
        if (Number.isNaN(d.getTime()) || d.getFullYear() < 2020) {
            return { data: dataLocalHoje(), data_origem: 'fallback_hoje' };
        }
        const dataFmt = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return { data: dataFmt, data_origem: 'api' };
    }

    function normalizar(texto) {
        return String(texto || '').trim().toLowerCase();
    }

    function ehUUID(valor) {
        return typeof valor === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(valor.trim());
    }

    function mapearDificuldade(nivelRaw) {
        const nivel = String(nivelRaw || '').trim().toUpperCase();
        if (nivel === 'EASY' || nivel === 'VERY_EASY' || nivel === 'FACIL') return 'facil';
        if (nivel === 'MEDIUM' || nivel === 'MODERATE' || nivel === 'MEDIA') return 'media';
        if (nivel === 'HARD' || nivel === 'VERY_HARD' || nivel === 'DIFICIL') return 'dificil';
        return 'desconhecida';
    }

    function parsearPathTopico(pathStr) {
        if (!pathStr || typeof pathStr !== 'string') return [];
        const limpo = pathStr.trim();
        if (!limpo) return [];
        if (limpo.includes('[$$]')) {
            return limpo.split('[$$]').map(s => s.trim()).filter(Boolean);
        }
        if (/\s*>\s*/.test(limpo)) {
            return limpo.split(/\s*>\s*/).map(s => s.trim()).filter(Boolean);
        }
        return [limpo];
    }

    function extrairTopicosInfo(topics) {
        if (!Array.isArray(topics) || topics.length === 0) {
            return {
                grande_area: 'pendente',
                especialidade: 'pendente',
                tema_central: 'pendente',
                tema: 'pendente',
                tema_path: null,
                topicos: []
            };
        }

        const topicosLimpos = topics.map(t => {
            if (typeof t === 'string') {
                const nome = t.trim();
                return nome ? { id: null, nome, path: nome, is_main: false } : null;
            }
            if (!t || typeof t !== 'object') return null;
            const path = typeof t.path === 'string' ? t.path.trim() : null;
            const nomeRaw = t.name ?? t.title ?? t.nome ?? null;
            const nome = typeof nomeRaw === 'string' ? nomeRaw.trim() : null;
            return {
                id: t.id ?? null,
                nome,
                path,
                is_main: Boolean(t.is_main_classification ?? t.is_main)
            };
        }).filter(Boolean);

        if (topicosLimpos.length === 0) {
            return {
                grande_area: 'pendente',
                especialidade: 'pendente',
                tema_central: 'pendente',
                tema: 'pendente',
                tema_path: null,
                topicos: []
            };
        }

        const principal = topicosLimpos.find(t => t.is_main && t.path);
        const segPrincipal = principal ? parsearPathTopico(principal.path) : [];

        let maisProfundo = topicosLimpos[0];
        let segMaisProfundo = parsearPathTopico(maisProfundo.path);
        for (const t of topicosLimpos.slice(1)) {
            const seg = parsearPathTopico(t.path);
            if (seg.length > segMaisProfundo.length || (seg.length === segMaisProfundo.length && t.is_main && !maisProfundo.is_main)) {
                maisProfundo = t;
                segMaisProfundo = seg;
            }
        }

        const escolhido = (principal && segPrincipal.length >= 3)
            ? principal
            : (segMaisProfundo.length > segPrincipal.length ? maisProfundo : (principal || maisProfundo));

        const partes = parsearPathTopico(escolhido.path);
        const grandeArea = partes[0] || 'pendente';
        const especialidade = partes[1] || 'pendente';
        const temaCentral = partes[2] || (partes.length === 2 ? partes[1] : 'pendente');
        const tema = partes.length >= 1 ? partes[partes.length - 1] : (escolhido.nome || 'pendente');

        return {
            grande_area: grandeArea,
            especialidade,
            tema_central: temaCentral,
            tema,
            tema_path: escolhido.path || null,
            topicos: topicosLimpos
        };
    }

    function obterCadernoAtivo() {
        const m = location.pathname.match(/\/cadernos\/([a-f0-9-]{8,})/i);
        if (m) return m[1].toLowerCase();
        if (cadernoDaRota.id && cadernoDaRota.rota === location.pathname) {
            return cadernoDaRota.id;
        }
        return null;
    }

    // 4. DEBUG SANITIZADO
    const CHAVES_TEXTO_PROIBIDAS = new Set([
        'statement', 'statement_text', 'statement_json', 'solution',
        'brief', 'complete', 'sanitized_brief', 'sanitized_complete',
        'body_support_html', 'alternatives', 'solution_video_resolutions',
        'solution_video_url', 'student_id', 'author_id'
    ]);

    function sanitizarParaDebug(val, chaveAtual = '', profundidade = 0) {
        if (profundidade > 5) return '[...]';
        if (val === null || val === undefined) return val;
        if (typeof val === 'string') {
            const limite = chaveAtual === 'path' ? 300 : 80;
            if (val.length > limite || val.includes('<')) return `[string len=${val.length}]`;
            return val;
        }
        if (typeof val !== 'object') return val;
        if (Array.isArray(val)) {
            return {
                _len: val.length,
                _ex: val.length > 0 ? sanitizarParaDebug(val[0], chaveAtual, profundidade + 1) : null
            };
        }
        const out = {};
        for (const [k, v] of Object.entries(val)) {
            if (CHAVES_TEXTO_PROIBIDAS.has(k)) {
                out[k] = Array.isArray(v) ? `[Array len=${v.length}]` : '[omitido]';
            } else {
                out[k] = sanitizarParaDebug(v, k, profundidade + 1);
            }
        }
        return out;
    }

    function normalizarChaveUrl(urlStr) {
        try {
            const u = new URL(urlStr, location.origin);
            return u.pathname
                .replace(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/gi, '{uuid}')
                .replace(/\/\d+(?=\/|$)/g, '/{id}');
        } catch (_) {
            return String(urlStr || '').split('?')[0];
        }
    }

    function registrarDebug(urlStr, data) {
        const chave = normalizarChaveUrl(urlStr);
        if (chave.includes('trial-limit') || chave.includes('/config') || chave.includes('/search/batch')) return;
        if (debugBuffer.size >= 20 && !debugBuffer.has(chave)) {
            const primeiraChave = debugBuffer.keys().next().value;
            debugBuffer.delete(primeiraChave);
        }
        debugBuffer.set(chave, {
            pagina: location.pathname,
            url_exemplo: String(urlStr).split('?')[0],
            amostra: sanitizarParaDebug(data)
        });
    }

    function copiarDebug() {
        const cadernoAtivo = obterCadernoAtivo();
        const payload = {
            versao_script: '2.7-rt',
            gerado_em: new Date().toISOString(),
            caderno_atual_id: cadernoAtivo,
            caderno_atual_nome: cadernoAtivo ? (cacheCadernos.get(cadernoAtivo) || null) : null,
            pastas_ignoradas: [...lerPastasIgnoradas()],
            listas_ignoradas: [...lerListasIgnoradas()],
            endpoints: Object.fromEntries(debugBuffer.entries())
        };
        const texto = JSON.stringify(payload, null, 2);

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(texto)
                .then(() => atualizarUI('Debug copiado! Cole no chat'))
                .catch(() => baixarArquivoDebug(texto));
        } else {
            baixarArquivoDebug(texto);
        }
    }

    function baixarArquivoDebug(texto) {
        const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `medtracker_debug_${dataLocalHoje()}.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        atualizarUI('Debug baixado (.txt)');
    }

    // 5. FILTRO REAL DA PASTA "MEL"
    function ehNomePastaIgnorado(nome) {
        if (!nome || typeof nome !== 'string') return false;
        const norm = normalizar(nome);
        return PASTAS_IGNORADAS.some(p => norm === p);
    }

    function ehPathIgnorado(pathStr) {
        if (!pathStr || typeof pathStr !== 'string') return false;
        const segmentos = pathStr
            .split(/[./\\>|]+/)
            .map(s => normalizar(s))
            .filter(Boolean);
        return PASTAS_IGNORADAS.some(p => segmentos.includes(p));
    }

    function lerSet(chave) {
        try {
            const raw = JSON.parse(localStorage.getItem(chave) || '[]');
            return new Set(Array.isArray(raw) ? raw.map(x => String(x).toLowerCase()) : []);
        } catch (_) {
            return new Set();
        }
    }

    function gravarSet(chave, set) {
        localStorage.setItem(chave, JSON.stringify([...set]));
    }

    function lerListasIgnoradas() {
        return lerSet(IGNORED_LISTS_KEY);
    }

    function lerPastasIgnoradas() {
        return lerSet(IGNORED_FOLDERS_KEY);
    }

    function registrarPastaIgnorada(pastaId) {
        if (!ehUUID(pastaId)) return false;
        const idNorm = pastaId.toLowerCase();
        const set = lerPastasIgnoradas();
        if (set.has(idNorm)) return false;
        set.add(idNorm);
        gravarSet(IGNORED_FOLDERS_KEY, set);
        return true;
    }

    function registrarListaIgnorada(listaId) {
        if (!ehUUID(listaId)) return false;
        const idNorm = listaId.toLowerCase();
        const set = lerListasIgnoradas();
        if (set.has(idNorm)) return false;
        set.add(idNorm);
        gravarSet(IGNORED_LISTS_KEY, set);
        return true;
    }

    function removerListaIgnorada(listaId) {
        if (!ehUUID(listaId)) return;
        const idNorm = listaId.toLowerCase();
        const set = lerListasIgnoradas();
        set.delete(idNorm);
        gravarSet(IGNORED_LISTS_KEY, set);
    }

    function expurgarRespostasDeListasIgnoradas() {
        const ignoradas = lerListasIgnoradas();
        if (ignoradas.size === 0) return 0;

        const lista = lerBanco();
        const filtrada = lista.filter(r => !r.caderno_id || !ignoradas.has(String(r.caderno_id).toLowerCase()));
        const removidas = lista.length - filtrada.length;
        if (removidas > 0) {
            gravarBanco(filtrada);
            if (alvoAtivo && !filtrada.some(r => String(r.id_questao) === alvoAtivo.id_questao && r.data === alvoAtivo.data)) {
                alvoAtivo = null;
                selecionarProximaPendente();
            }
        }
        return removidas;
    }

    function varrerArvoreDePastas(url, data) {
        let herdouIgnorado = false;
        const matchPasta = url.match(REGEX_PASTAS);
        if (matchPasta) {
            let pathUrl = matchPasta[1];
            try { pathUrl = decodeURIComponent(pathUrl); } catch (_) {}
            if (ehPathIgnorado(pathUrl)) herdouIgnorado = true;
        }

        const pastasConhecidas = lerPastasIgnoradas();
        let novasListas = 0;

        function visitarNo(no, ignoradoPorPai, depth = 0, visitados = new Set()) {
            if (!no || typeof no !== 'object' || depth > 8 || visitados.has(no)) return;
            visitados.add(no);

            if (Array.isArray(no)) {
                for (const item of no) visitarNo(item, ignoradoPorPai, depth + 1, visitados);
                return;
            }

            const idStr = ehUUID(no.id) ? no.id.toLowerCase() : null;
            const tag = String(no.tag || '').toUpperCase();
            const ehPasta = tag === 'FOLDER' || Array.isArray(no.subitems);

            if (idStr && !ehPasta && typeof no.name === 'string' && no.name.trim()) {
                cacheCadernos.set(idStr, no.name.trim());
            }

            const ignorarEsteRamo =
                ignoradoPorPai ||
                (ehPasta && ehNomePastaIgnorado(no.name)) ||
                ehPathIgnorado(no.path) ||
                (ehPasta && idStr && pastasConhecidas.has(idStr));

            if (ignorarEsteRamo && idStr) {
                if (ehPasta) {
                    registrarPastaIgnorada(idStr);
                    pastasConhecidas.add(idStr);
                } else if (registrarListaIgnorada(idStr)) {
                    novasListas++;
                }
            }

            if (Array.isArray(no.subitems)) {
                for (const sub of no.subitems) visitarNo(sub, ignorarEsteRamo, depth + 1, visitados);
            }
        }

        const raiz = data?.data?.items ?? data?.data ?? data;
        visitarNo(raiz, herdouIgnorado);

        if (novasListas > 0) {
            const removidas = expurgarRespostasDeListasIgnoradas();
            atualizarUI(
                removidas > 0
                    ? `Mel: ${novasListas} lista(s) bloq. (-${removidas})`
                    : `Mel: ${novasListas} lista(s) bloqueada(s)`
            );
        }
    }

    function breadcrumbEhPastaIgnorada() {
        const elementos = document.querySelectorAll('[class*="breadcrumb"]');
        for (const el of elementos) {
            const partes = normalizar(el.textContent).split(/[>/|]/).map(s => s.trim());
            if (PASTAS_IGNORADAS.some(p => partes.includes(p))) return true;
        }
        return false;
    }

    function cadernoEstaIgnorado(cadernoId) {
        if (cadernoId && lerListasIgnoradas().has(String(cadernoId).toLowerCase())) return true;
        if (breadcrumbEhPastaIgnorada()) return true;
        return false;
    }

    function alternarIgnorarCadernoAtual() {
        const cadernoId = obterCadernoAtivo();
        if (!cadernoId) return;

        if (lerListasIgnoradas().has(cadernoId)) {
            removerListaIgnorada(cadernoId);
            atualizarUI('Lista reativada');
        } else {
            registrarListaIgnorada(cadernoId);
            const removidas = expurgarRespostasDeListasIgnoradas();
            atualizarUI(removidas > 0 ? `Lista ignorada (-${removidas})` : 'Lista ignorada');
        }
    }

    // 6. CACHE PASSIVO DE METADADOS
    function guardarMetadados(item) {
        if (!item || typeof item !== 'object') return;
        const idBruto = item.id ?? item.question_id ?? item.questao_id;
        if (!idBruto || !/^\d+$/.test(String(idBruto))) return;

        const topInfo = extrairTopicosInfo(item.topics);
        const difRaw = item.difficulty_level ?? null;
        const anoProva = item.exams?.[0]?.year ?? null;

        if (topInfo.topicos.length > 0 || difRaw || anoProva) {
            const atual = cacheMetadados.get(String(idBruto)) || {};
            cacheMetadados.set(String(idBruto), {
                dificuldade_raw: difRaw || atual.dificuldade_raw || null,
                dificuldade: difRaw ? mapearDificuldade(difRaw) : (atual.dificuldade || 'desconhecida'),
                grande_area: topInfo.grande_area !== 'pendente' ? topInfo.grande_area : (atual.grande_area || 'pendente'),
                especialidade: topInfo.especialidade !== 'pendente' ? topInfo.especialidade : (atual.especialidade || 'pendente'),
                tema_central: topInfo.tema_central !== 'pendente' ? topInfo.tema_central : (atual.tema_central || 'pendente'),
                tema: topInfo.tema !== 'pendente' ? topInfo.tema : (atual.tema || 'pendente'),
                tema_path: topInfo.tema_path || atual.tema_path || null,
                topicos: topInfo.topicos.length > 0 ? topInfo.topicos : (atual.topicos || []),
                ano_prova: anoProva ?? atual.ano_prova ?? null
            });
        }
    }

    // 7. ROTEAMENTO PRINCIPAL
    function rotearPayload(url, data) {
        registrarDebug(url, data);

        if (REGEX_PASTAS.test(url)) {
            varrerArvoreDePastas(url, data);
            return;
        }

        const matchInfoCaderno = url.match(REGEX_CADERNO_INFO);
        if (matchInfoCaderno) {
            const idCaderno = matchInfoCaderno[1].toLowerCase();
            const info = data?.data ?? data;
            if (typeof info?.name === 'string' && info.name.trim()) {
                cacheCadernos.set(idCaderno, info.name.trim());
            }
            cadernoDaRota = { id: idCaderno, rota: location.pathname };
            atualizarUI(null);
            return;
        }

        const matchCaderno = url.match(REGEX_CADERNO_QUESTOES);
        if (matchCaderno) {
            const cadernoId = matchCaderno[1].toLowerCase();
            cadernoDaRota = { id: cadernoId, rota: location.pathname };
            const itens = Array.isArray(data?.data) ? data.data : [];

            itens.forEach(guardarMetadados);

            if (cadernoEstaIgnorado(cadernoId)) {
                const removidas = expurgarRespostasDeListasIgnoradas();
                atualizarUI(removidas > 0 ? `Ignorado: Mel (-${removidas})` : 'Ignorado (lista da Mel)');
                return;
            }

            let novas = 0;
            const nomeCaderno = cacheCadernos.get(cadernoId) || null;
            const lotesSync = [];

            itens.forEach(item => {
                const us = item?.user_solution;
                if (!us || typeof us.is_correct !== 'boolean') return;

                const meta = cacheMetadados.get(String(item.id)) || {};
                const infoData = parsearDataResposta(us.created_at || us.answered_at || us.updated_at || null);
                const reg = {
                    id_questao: String(item.id),
                    caderno_id: cadernoId,
                    caderno_nome: nomeCaderno,
                    data: infoData.data,
                    data_origem: infoData.data_origem,
                    origem: us.origin || 'NOTEBOOK',
                    grande_area: meta.grande_area || 'pendente',
                    especialidade: meta.especialidade || 'pendente',
                    tema_central: meta.tema_central || 'pendente',
                    tema: meta.tema || 'pendente',
                    tema_path: meta.tema_path || null,
                    topicos: meta.topicos || [],
                    ano_prova: meta.ano_prova ?? null,
                    acertou: us.is_correct,
                    dificuldade: meta.dificuldade || mapearDificuldade(item.difficulty_level),
                    dificuldade_raw: meta.dificuldade_raw || item.difficulty_level || null,
                    motivo: us.is_correct ? 'acerto_consciente' : 'nao_classificado'
                };
                if (salvarSemDuplicar(reg, false)) novas++;
                lotesSync.push(reg);
            });

            if (lotesSync.length > 0) enviarParaMedTracker(lotesSync);

            if (novas > 0) {
                selecionarProximaPendente();
                atualizarUI(`+${novas} da lista`);
            } else {
                atualizarUI('Lista verificada');
            }
            return;
        }

        const matchResposta = url.match(REGEX_RESPOSTA_INDIVIDUAL);
        if (matchResposta) {
            const idQuestao = String(matchResposta[1]);
            const payload = (data && typeof data.data === 'object') ? data.data : data;

            if (typeof payload?.is_correct !== 'boolean') {
                atualizarUI(`Sem is_correct (#${idQuestao})`);
                return;
            }

            const cadernoId = obterCadernoAtivo();
            if (cadernoEstaIgnorado(cadernoId)) {
                atualizarUI('Ignorado (lista da Mel)');
                return;
            }

            const meta = cacheMetadados.get(idQuestao) || {};
            const infoData = parsearDataResposta(payload.created_at || null);

            const reg = {
                id_questao: idQuestao,
                caderno_id: cadernoId,
                caderno_nome: cadernoId ? (cacheCadernos.get(cadernoId) || null) : null,
                data: infoData.data,
                data_origem: infoData.data_origem === 'api' ? 'api' : 'captura_pc',
                origem: payload.origin || 'QUESTOES',
                grande_area: meta.grande_area || 'pendente',
                especialidade: meta.especialidade || 'pendente',
                tema_central: meta.tema_central || 'pendente',
                tema: meta.tema || 'pendente',
                tema_path: meta.tema_path || null,
                topicos: meta.topicos || [],
                ano_prova: meta.ano_prova ?? null,
                acertou: payload.is_correct,
                dificuldade: meta.dificuldade || 'desconhecida',
                dificuldade_raw: meta.dificuldade_raw || null,
                motivo: payload.is_correct ? 'acerto_consciente' : 'nao_classificado'
            };

            const salvou = salvarSemDuplicar(reg, true);
            enviarParaMedTracker(reg, true);
            alvoAtivo = { id_questao: idQuestao, data: infoData.data };
            atualizarUI(
                salvou
                    ? `Salva #${idQuestao} (${reg.acertou ? 'Acerto' : 'Erro'})`
                    : `Atualizada #${idQuestao} (${reg.acertou ? 'Acerto' : 'Erro'})`
            );
            return;
        }

        const container = data?.data ?? data;
        if (Array.isArray(container)) {
            container.forEach(guardarMetadados);
        } else if (container && typeof container === 'object') {
            guardarMetadados(container);
        }
    }

    // 8. ARMAZENAMENTO, DEDUPLICAÇÃO E MIGRAÇÃO v2.6
    function lerBanco() {
        try {
            const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
            return Array.isArray(raw) ? raw : [];
        } catch (_) {
            return [];
        }
    }

    function gravarBanco(lista) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(lista));
    }

    function enriquecerRegistro(atual, novo) {
        let mudou = false;
        const camposTexto = ['grande_area', 'especialidade', 'tema_central', 'tema'];
        for (const campo of camposTexto) {
            if ((!atual[campo] || atual[campo] === 'pendente' || String(atual[campo]).includes('[$$]')) &&
                novo[campo] && novo[campo] !== 'pendente' && !String(novo[campo]).includes('[$$]')) {
                atual[campo] = novo[campo];
                mudou = true;
            }
        }
        if ((!atual.tema_path || !Array.isArray(atual.topicos) || atual.topicos.length === 0) &&
            novo.tema_path && Array.isArray(novo.topicos) && novo.topicos.length > 0) {
            atual.tema_path = novo.tema_path;
            atual.topicos = novo.topicos;
            mudou = true;
        }
        if ((!atual.dificuldade || atual.dificuldade === 'desconhecida') &&
            novo.dificuldade && novo.dificuldade !== 'desconhecida') {
            atual.dificuldade = novo.dificuldade;
            atual.dificuldade_raw = novo.dificuldade_raw || null;
            mudou = true;
        }
        if (!atual.caderno_id && novo.caderno_id) {
            atual.caderno_id = novo.caderno_id;
            mudou = true;
        }
        if (!atual.caderno_nome && novo.caderno_nome) {
            atual.caderno_nome = novo.caderno_nome;
            mudou = true;
        }
        if (!atual.ano_prova && novo.ano_prova) {
            atual.ano_prova = novo.ano_prova;
            mudou = true;
        }
        if (atual.motivo === 'nao_classificado' && novo.motivo && novo.motivo !== 'nao_classificado') {
            atual.motivo = novo.motivo;
            mudou = true;
        }
        return mudou;
    }

    function migrarBancoExistente() {
        const lista = lerBanco();
        if (lista.length === 0) return;

        let alterou = false;
        const mapaPorChave = new Map();
        const migrada = [];

        for (const r of lista) {
            if (!r || !r.id_questao) continue;
            const copia = { ...r, id_questao: String(r.id_questao) };

            if (dataEhInvalida(copia.data)) {
                copia.data = dataLocalHoje();
                copia.data_origem = 'fallback_migracao';
                alterou = true;
            }

            const precisaReparse =
                String(copia.grande_area || '').includes('[$$]') ||
                !copia.especialidade ||
                !copia.tema_central ||
                !copia.tema_path;

            if (precisaReparse && ((Array.isArray(copia.topicos) && copia.topicos.length > 0) || copia.tema_path)) {
                const topicsRaw = (Array.isArray(copia.topicos) && copia.topicos.length > 0)
                    ? copia.topicos.map(t => ({
                        id: t.id ?? null,
                        name: t.nome ?? t.name ?? null,
                        path: t.path ?? null,
                        is_main_classification: Boolean(t.is_main ?? t.is_main_classification)
                    }))
                    : [{ name: copia.tema || null, path: copia.tema_path, is_main_classification: true }];

                const info = extrairTopicosInfo(topicsRaw);
                if (info.grande_area !== 'pendente') {
                    copia.grande_area = info.grande_area;
                    copia.especialidade = info.especialidade;
                    copia.tema_central = info.tema_central;
                    copia.tema = info.tema;
                    copia.tema_path = info.tema_path;
                    copia.topicos = info.topicos;
                    alterou = true;
                }
            }

            const chave = `${copia.id_questao}|${copia.data}`;
            if (mapaPorChave.has(chave)) {
                enriquecerRegistro(mapaPorChave.get(chave), copia);
                alterou = true;
            } else {
                mapaPorChave.set(chave, copia);
                migrada.push(copia);
            }
        }

        if (alterou) {
            gravarBanco(migrada);
        }
    }

    function salvarSemDuplicar(novo, sobrescreverSeIndividual) {
        const lista = lerBanco();
        const idNovo = String(novo.id_questao);

        if (!sobrescreverSeIndividual && novo.data_origem !== 'api') {
            const idxExistente = lista.findIndex(r =>
                String(r.id_questao) === idNovo &&
                Boolean(r.acertou) === Boolean(novo.acertou)
            );
            if (idxExistente >= 0) {
                if (enriquecerRegistro(lista[idxExistente], novo)) {
                    gravarBanco(lista);
                }
                return false;
            }
        }

        const idx = lista.findIndex(r => String(r.id_questao) === idNovo && r.data === novo.data);

        if (idx >= 0) {
            const atual = lista[idx];
            if (!sobrescreverSeIndividual) {
                if (enriquecerRegistro(atual, novo)) gravarBanco(lista);
                return false;
            }
            enriquecerRegistro(novo, atual);
            if (atual.motivo !== 'nao_classificado' && novo.motivo === 'nao_classificado') {
                novo.motivo = atual.motivo;
            }
            lista[idx] = novo;
            gravarBanco(lista);
            return false;
        }

        lista.push(novo);
        gravarBanco(lista);
        return true;
    }

    // 9. FILA DE CLASSIFICAÇÃO
    function obterPendentes() {
        const ignoradas = lerListasIgnoradas();
        return lerBanco().filter(r =>
            !r.acertou &&
            r.motivo === 'nao_classificado' &&
            (!r.caderno_id || !ignoradas.has(String(r.caderno_id).toLowerCase()))
        );
    }

    function selecionarProximaPendente() {
        const pendentes = obterPendentes();
        if (pendentes.length > 0) {
            const ult = pendentes[pendentes.length - 1];
            alvoAtivo = { id_questao: String(ult.id_questao), data: ult.data };
        } else {
            alvoAtivo = null;
        }
    }

    function classificarAtiva(motivo) {
        if (!alvoAtivo) selecionarProximaPendente();
        if (!alvoAtivo) return;

        const lista = lerBanco();
        let idx = lista.findIndex(r => String(r.id_questao) === alvoAtivo.id_questao && r.data === alvoAtivo.data);
        if (idx < 0) {
            for (let i = lista.length - 1; i >= 0; i--) {
                if (String(lista[i].id_questao) === alvoAtivo.id_questao) {
                    idx = i;
                    break;
                }
            }
        }
        if (idx < 0) return;

        lista[idx].motivo = motivo;
        gravarBanco(lista);
        enviarParaMedTracker(lista[idx], true);

        const idSalvo = alvoAtivo.id_questao;
        alvoAtivo = null;
        selecionarProximaPendente();
        atualizarUI(`#${idSalvo} -> ${motivo}`);
    }

    function exportarJSON() {
        const dados = localStorage.getItem(STORAGE_KEY) || '[]';
        const blob = new Blob([dados], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `respostas_${dataLocalHoje()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    // 10. POSICIONAMENTO, ARRASTE E INTERFACE RETRÁTIL
    function limitarPosicao(left, top, largura, altura) {
        const maxLeft = Math.max(MARGIN_PX, window.innerWidth - largura - MARGIN_PX);
        const maxTop = Math.max(MARGIN_PX, window.innerHeight - altura - MARGIN_PX);
        return {
            left: Math.min(Math.max(MARGIN_PX, left), maxLeft),
            top: Math.min(Math.max(MARGIN_PX, top), maxTop)
        };
    }

    function lerPosicaoSalva() {
        try {
            const raw = localStorage.getItem(UI_POS_KEY);
            if (!raw) return null;
            const pos = JSON.parse(raw);
            if (typeof pos?.left === 'number' && typeof pos?.top === 'number' &&
                Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
                return pos;
            }
        } catch (_) {}
        return null;
    }

    function salvarPosicao(left, top) {
        try {
            localStorage.setItem(UI_POS_KEY, JSON.stringify({
                left: Math.round(left),
                top: Math.round(top)
            }));
        } catch (_) {}
    }

    function obterPosicaoPadraoFab(largura, altura) {
        return limitarPosicao(
            window.innerWidth - largura - 16,
            window.innerHeight - altura - 96,
            largura,
            altura
        );
    }

    function aplicarPosicao(el, left, top, fallbackW, fallbackH) {
        const w = el.offsetWidth || fallbackW;
        const h = el.offsetHeight || fallbackH;
        const pos = limitarPosicao(left, top, w, h);
        el.style.left = `${pos.left}px`;
        el.style.top = `${pos.top}px`;
        el.style.right = 'auto';
        el.style.bottom = 'auto';
        return pos;
    }

    function posicionarFab() {
        const fab = document.getElementById('medtracker-fab');
        if (!fab || fab.style.display === 'none') return;
        const w = fab.offsetWidth || fabSize.w;
        const h = fab.offsetHeight || fabSize.h;
        fabSize = { w, h };
        const base = lerPosicaoSalva() || obterPosicaoPadraoFab(w, h);
        aplicarPosicao(fab, base.left, base.top, w, h);
    }

    function posicionarPainelPertoDoFab() {
        const bar = document.getElementById('medtracker-bar');
        if (!bar || bar.style.display === 'none') return;

        const base = lerPosicaoSalva() || obterPosicaoPadraoFab(fabSize.w, fabSize.h);
        const barW = bar.offsetWidth || 270;
        const barH = bar.offsetHeight || 160;

        const naMetadeDireita = (base.left + fabSize.w / 2) > (window.innerWidth / 2);
        const naMetadeInferior = (base.top + fabSize.h / 2) > (window.innerHeight / 2);

        const targetLeft = naMetadeDireita ? (base.left + fabSize.w - barW) : base.left;
        const targetTop = naMetadeInferior ? (base.top + fabSize.h - barH) : base.top;
        aplicarPosicao(bar, targetLeft, targetTop, barW, barH);
    }

    function manterUINaTela() {
        if (menuAberto) {
            const bar = document.getElementById('medtracker-bar');
            if (!bar) return;
            const rect = bar.getBoundingClientRect();
            aplicarPosicao(bar, rect.left, rect.top, bar.offsetWidth || 270, bar.offsetHeight || 160);
        } else {
            posicionarFab();
        }
    }

    function habilitarArraste(handleEl, targetEl, options = {}) {
        const { onDragEnd } = options;

        handleEl.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (handleEl !== targetEl && e.target.closest('button')) return;

            const rect = targetEl.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            const originLeft = rect.left;
            const originTop = rect.top;
            let moveu = false;

            handleEl.style.cursor = 'grabbing';
            try { handleEl.setPointerCapture(e.pointerId); } catch (_) {}

            function onMove(ev) {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                if (!moveu && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
                    moveu = true;
                }
                if (moveu) {
                    ev.preventDefault();
                    aplicarPosicao(targetEl, originLeft + dx, originTop + dy, rect.width, rect.height);
                }
            }

            function encerrar(ev) {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', encerrar);
                window.removeEventListener('pointercancel', encerrar);
                handleEl.style.cursor = 'grab';

                try {
                    if (handleEl.hasPointerCapture && handleEl.hasPointerCapture(ev.pointerId)) {
                        handleEl.releasePointerCapture(ev.pointerId);
                    }
                } catch (_) {}

                if (moveu && onDragEnd) {
                    onDragEnd(targetEl.getBoundingClientRect());
                }
            }

            window.addEventListener('pointermove', onMove);
            window.addEventListener('pointerup', encerrar);
            window.addEventListener('pointercancel', encerrar);
        });
    }

    function alternarMenu(abrir) {
        menuAberto = typeof abrir === 'boolean' ? abrir : !menuAberto;
        const fab = document.getElementById('medtracker-fab');
        const bar = document.getElementById('medtracker-bar');
        if (!fab || !bar) return;

        if (menuAberto) {
            if (fab.style.display !== 'none') {
                const r = fab.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) fabSize = { w: r.width, h: r.height };
            }
            fab.style.display = 'none';
            bar.style.display = 'flex';
            posicionarPainelPertoDoFab();
        } else {
            bar.style.display = 'none';
            fab.style.display = 'flex';
            posicionarFab();
        }
    }

    function criarUI() {
        if (!document.body || document.getElementById('medtracker-fab')) return;

        const fab = document.createElement('button');
        fab.id = 'medtracker-fab';
        fab.title = 'Clique para abrir · Arraste para mover';
        fab.style.cssText = 'position:fixed;bottom:96px;right:16px;z-index:2147483647;background:#1e1e2e;color:#a6e3a1;border:1px solid #45475a;padding:8px 12px;border-radius:20px;font-family:sans-serif;font-size:12px;font-weight:bold;cursor:grab;touch-action:none;user-select:none;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;gap:6px;';
        fab.innerHTML = `
            <span>MT</span>
            <span id="mt-fab-badge" style="background:#f38ba8;color:#111;padding:1px 6px;border-radius:10px;font-size:11px;display:none;">0</span>
        `;

        fab.addEventListener('click', (e) => {
            if (suprimirClickFab) {
                suprimirClickFab = false;
                e.preventDefault();
                e.stopPropagation();
                return;
            }
            alternarMenu(true);
        });

        const bar = document.createElement('div');
        bar.id = 'medtracker-bar';
        bar.style.cssText = 'position:fixed;bottom:96px;right:16px;z-index:2147483647;background:#1e1e2e;color:#fff;padding:10px;border-radius:8px;font-family:sans-serif;font-size:12px;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:none;flex-direction:column;gap:6px;min-width:270px;';

        bar.innerHTML = `
            <div id="mt-header" title="Arraste para mover" style="display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:grab;touch-action:none;user-select:none;">
                <span id="mt-status" style="font-weight:bold;color:#a6e3a1;">MedTracker ativo</span>
                <div style="display:flex;align-items:center;gap:6px;">
                    <span id="mt-pendentes" style="background:#f38ba8;color:#111;padding:1px 6px;border-radius:10px;font-weight:bold;display:none;">0 pend.</span>
                    <button id="mt-minimize" title="Recolher" style="background:transparent;color:#cdd6f4;border:none;cursor:pointer;font-size:14px;font-weight:bold;padding:0 4px;">—</button>
                </div>
            </div>
            <div id="mt-alvo" style="color:#cdd6f4;font-size:11px;">Aguardando questão...</div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
                <button data-m="nao_sei">[1] Não sei</button>
                <button data-m="confundi">[2] Confundi</button>
                <button data-m="interpretacao">[3] Interp.</button>
                <button data-m="atencao">[4] Atenção</button>
                <button data-m="chute">[5] Chute</button>
            </div>
            <div style="display:flex;gap:4px;">
                <button id="mt-ignore-list" style="flex:1;background:#45475a;color:#fff;border:none;padding:5px;border-radius:4px;cursor:pointer;font-size:11px;display:none;">Ignorar esta lista</button>
                <button id="mt-copy-debug" style="flex:1;background:#f9e2af;color:#111;border:none;padding:5px;border-radius:4px;cursor:pointer;font-size:11px;font-weight:bold;">Copiar Debug</button>
            </div>
            <button id="mt-export" style="background:#89b4fa;color:#111;border:none;padding:5px;border-radius:4px;cursor:pointer;font-weight:bold;">Baixar JSON</button>
        `;

        bar.querySelectorAll('button[data-m]').forEach(btn => {
            btn.style.cssText = 'background:#313244;color:#fff;border:1px solid #45475a;padding:4px 6px;border-radius:4px;cursor:pointer;';
            btn.onclick = () => classificarAtiva(btn.dataset.m);
        });

        bar.querySelector('#mt-minimize').onclick = () => alternarMenu(false);
        bar.querySelector('#mt-ignore-list').onclick = alternarIgnorarCadernoAtual;
        bar.querySelector('#mt-copy-debug').onclick = copiarDebug;
        bar.querySelector('#mt-export').onclick = exportarJSON;

        document.body.appendChild(fab);
        document.body.appendChild(bar);

        habilitarArraste(fab, fab, {
            onDragEnd(rect) {
                fabSize = { w: rect.width || fabSize.w, h: rect.height || fabSize.h };
                salvarPosicao(rect.left, rect.top);
                suprimirClickFab = true;
                setTimeout(() => { suprimirClickFab = false; }, 100);
            }
        });

        const header = bar.querySelector('#mt-header');
        habilitarArraste(header, bar, {
            onDragEnd(rect) {
                const naMetadeDireita = (rect.left + rect.width / 2) > (window.innerWidth / 2);
                const naMetadeInferior = (rect.top + rect.height / 2) > (window.innerHeight / 2);
                const nextFabLeft = naMetadeDireita ? (rect.right - fabSize.w) : rect.left;
                const nextFabTop = naMetadeInferior ? (rect.bottom - fabSize.h) : rect.top;
                const pos = limitarPosicao(nextFabLeft, nextFabTop, fabSize.w, fabSize.h);
                salvarPosicao(pos.left, pos.top);
            }
        });

        posicionarFab();
        atualizarUI('MedTracker v2.7-rt ativo');
        window.addEventListener('resize', manterUINaTela);
    }

    function atualizarUI(msg) {
        const statusEl = document.getElementById('mt-status');
        const pendEl = document.getElementById('mt-pendentes');
        const fabBadge = document.getElementById('mt-fab-badge');
        const alvoEl = document.getElementById('mt-alvo');
        const ignoreBtn = document.getElementById('mt-ignore-list');

        if (statusEl && msg) statusEl.textContent = msg;

        const qtd = obterPendentes().length;
        if (pendEl) {
            pendEl.textContent = `${qtd} pend.`;
            pendEl.style.display = qtd > 0 ? 'inline-block' : 'none';
        }
        if (fabBadge) {
            fabBadge.textContent = qtd;
            fabBadge.style.display = qtd > 0 ? 'inline-block' : 'none';
        }
        if (alvoEl) {
            const totalHoje = lerBanco().filter(r => r.data === dataLocalHoje()).length;
            alvoEl.textContent = alvoAtivo
                ? `Classificando: #${alvoAtivo.id_questao} · Hoje: ${totalHoje}`
                : `Tudo classificado · Hoje: ${totalHoje}`;
        }
        if (ignoreBtn) {
            const cadernoAtivo = obterCadernoAtivo();
            if (cadernoAtivo) {
                const ignorada = lerListasIgnoradas().has(cadernoAtivo);
                ignoreBtn.style.display = 'inline-block';
                ignoreBtn.textContent = ignorada ? 'Reativar esta lista' : 'Ignorar esta lista';
                ignoreBtn.style.background = ignorada ? '#f38ba8' : '#45475a';
                ignoreBtn.style.color = ignorada ? '#111' : '#fff';
            } else {
                ignoreBtn.style.display = 'none';
            }
        }
        manterUINaTela();
    }

    migrarBancoExistente();

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', criarUI);
    } else {
        criarUI();
    }

    window.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.altKey || e.metaKey) return;
        const el = document.activeElement;
        if (el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable)) return;
        const mapa = { '1': 'nao_sei', '2': 'confundi', '3': 'interpretacao', '4': 'atencao', '5': 'chute' };
        if (mapa[e.key]) classificarAtiva(mapa[e.key]);
    });
})();