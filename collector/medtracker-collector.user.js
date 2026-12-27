// ==UserScript==
// @name         Gerador de Revisão — Coletor Passivo Direto (PC + Celular)
// @namespace    https://github.com/bruno-rinaldi/gerador-revisao
// @version      4.0.1
// @description  Coletor passivo (SPEC-005 v1.0 / ADR-0005): leitura somente-leitura, envio direto via GM_xmlhttpRequest exclusivo para localhost ou gerador-revisao.vercel.app com Token Pessoal.
// @match        https://*.estrategia.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @connect      localhost
// @connect      gerador-revisao.vercel.app
// @run-at       document-start
// ==/UserScript==

(function () {
    'use strict';

    // 1. CONFIGURAÇÃO
    const COLLECTOR_VERSION = '4.0.1';
    const SCHEMA_VERSION = '1.0';
    const SOURCE_ID = 'estrategia-med';
    const PROD_ENDPOINT_URL = 'https://gerador-revisao.vercel.app/api/coletor/respostas';
    const DEV_ENDPOINT_URL = 'http://localhost:3000/api/coletor/respostas';

    const REGEX_RESPOSTA_INDIVIDUAL = /\/bff\/questions\/(\d+)\/answer(?:[?#]|$)/;
    const REGEX_CADERNO_QUESTOES = /\/bff\/questions\/notebooks\/([a-f0-9-]{8,})\/questions(?:[?#]|$)/i;
    const REGEX_CADERNO_INFO = /\/bff\/questions\/notebooks\/([a-f0-9-]{8,})(?:[?#]|$)/i;
    const REGEX_PASTAS = /\/bff\/questions\/folders\/(.+?)(?:[?#]|$)/i;
    const PASTAS_IGNORADAS = ['mel'];

    const CFG_KEY = 'gr_collector_config';
    const IGNORED_LISTS_KEY = 'gr_listas_ignoradas';
    const IGNORED_FOLDERS_KEY = 'gr_pastas_ignoradas';
    const UI_POS_KEY = 'gr_ui_pos';

    const MARGIN_PX = 8;
    const DRAG_THRESHOLD_PX = 5;

    const cacheMetadados = new Map();
    const cacheCadernos = new Map();
    const debugBuffer = new Map();
    // Mantém apenas pendências de classificação da sessão atual em memória (sem acumular histórico local)
    const filaClassificacaoSessao = [];
    let cadernoDaRota = { id: null, rota: null };
    let alvoAtivo = null; // registro completo da questão em classificação
    let enviadasSessao = 0;
    let menuAberto = false;
    let configAberta = false;
    let fabSize = { w: 58, h: 32 };
    let suprimirClickFab = false;

    // 2. STORAGE SEGURO DA EXTENSÃO (somente config + fila transitória de retry isolada por token)
    function gmGet(chave, fallback) {
        try {
            if (typeof GM_getValue === 'function') {
                return GM_getValue(chave, fallback);
            }
            const raw = localStorage.getItem(chave);
            return raw ? JSON.parse(raw) : fallback;
        } catch (_) {
            return fallback;
        }
    }

    function gmSet(chave, valor) {
        try {
            if (typeof GM_setValue === 'function') {
                GM_setValue(chave, valor);
                return;
            }
            localStorage.setItem(chave, JSON.stringify(valor));
        } catch (_) {}
    }

    function lerConfig() {
        const cfg = gmGet(CFG_KEY, { endpointUrl: PROD_ENDPOINT_URL, token: '' });
        return {
            endpointUrl: String(cfg?.endpointUrl || PROD_ENDPOINT_URL).trim().replace(/\/+$/, ''),
            token: String(cfg?.token || '').trim()
        };
    }

    function salvarConfig(endpointUrl, token) {
        gmSet(CFG_KEY, {
            endpointUrl: String(endpointUrl || '').trim().replace(/\/+$/, ''),
            token: String(token || '').trim()
        });
    }

    function chaveFilaRetry(token) {
        // Isola fila transitória por prefixo do token para impedir mistura caso troquem de conta no mesmo navegador
        const prefixo = String(token || 'anon').slice(0, 12);
        return `gr_retry_queue_${prefixo}`;
    }

    function lerFilaRetry(token) {
        const lista = gmGet(chaveFilaRetry(token), []);
        return Array.isArray(lista) ? lista : [];
    }

    function gravarFilaRetry(token, lista) {
        gmSet(chaveFilaRetry(token), Array.isArray(lista) ? lista : []);
    }

    // 3. AUXILIARES PUROS (DATA, DIFICULDADE, PARSE [$$] E ENVELOPE SPEC-005)
    function dataLocalHoje(agora = new Date()) {
        return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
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

    function parsearDataResposta(valor, agora = new Date()) {
        if (!valor || typeof valor !== 'string') {
            return { data: dataLocalHoje(agora), data_origem: 'fallback_hoje' };
        }
        const trimmed = valor.trim();
        if (!trimmed || /^0{1,4}-/.test(trimmed)) {
            return { data: dataLocalHoje(agora), data_origem: 'fallback_hoje' };
        }
        const d = new Date(trimmed);
        if (Number.isNaN(d.getTime()) || d.getFullYear() < 2020) {
            return { data: dataLocalHoje(agora), data_origem: 'fallback_hoje' };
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

    function limparPathNormalizado(pathStr) {
        const segs = parsearPathTopico(pathStr);
        return segs.length > 0 ? segs.join('[$$]') : null;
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
                return nome ? { id: null, nome, path: limparPathNormalizado(nome), is_main: false } : null;
            }
            if (!t || typeof t !== 'object') return null;
            const path = typeof t.path === 'string' ? limparPathNormalizado(t.path) : null;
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

    function montarEnvelopeExportacao(registros, agora = new Date()) {
        const limpos = (Array.isArray(registros) ? registros : [])
            .filter(r => r && r.id_questao)
            .map(r => ({
                ...r,
                id_questao: String(r.id_questao).trim(),
                data: dataEhInvalida(r.data) ? dataLocalHoje(agora) : String(r.data).trim(),
                grande_area: String(r.grande_area || 'pendente').trim(),
                especialidade: String(r.especialidade || 'pendente').trim(),
                tema_central: String(r.tema_central || 'pendente').trim(),
                tema: String(r.tema || 'pendente').trim(),
                tema_path: limparPathNormalizado(r.tema_path),
                topicos: Array.isArray(r.topicos)
                    ? r.topicos.map(t => ({
                        id: t.id ?? null,
                        nome: String(t.nome || '').trim(),
                        path: limparPathNormalizado(t.path),
                        is_main: Boolean(t.is_main)
                    })).filter(t => t.nome)
                    : []
            }));

        return {
            schema_version: SCHEMA_VERSION,
            source: SOURCE_ID,
            collector_version: COLLECTOR_VERSION,
            exported_at: agora.toISOString(),
            items: limpos
        };
    }

    function chaveRegistro(r) {
        return `${r.id_questao}|${r.data}`;
    }

    function mesclarFilaRetry(filaAtual, novos) {
        const mapa = new Map();
        for (const item of filaAtual) {
            if (item && item.id_questao) mapa.set(chaveRegistro(item), item);
        }
        for (const item of novos) {
            if (item && item.id_questao) mapa.set(chaveRegistro(item), item);
        }
        return [...mapa.values()];
    }

    // Exportação opcional somente para testes automatizados em Node/Vitest
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = {
            COLLECTOR_VERSION,
            SCHEMA_VERSION,
            SOURCE_ID,
            chaveFilaRetry,
            mesclarFilaRetry,
            dataLocalHoje,
            dataEhInvalida,
            parsearDataResposta,
            mapearDificuldade,
            parsearPathTopico,
            limparPathNormalizado,
            extrairTopicosInfo,
            montarEnvelopeExportacao
        };
        if (typeof window === 'undefined') return;
    }

    // 4. ENVIO DIRETO VIA GM_xmlhttpRequest EXCLUSIVO (sem fallback fetch para nunca acionar CSP da página)
    function enviarLoteParaApp(registros, origem = 'auto') {
        const lista = Array.isArray(registros) ? registros.filter(r => r && r.id_questao) : [];
        if (lista.length === 0) return;

        const { endpointUrl, token } = lerConfig();
        if (!endpointUrl || !token) {
            const pendentes = mesclarFilaRetry(lerFilaRetry(token), lista);
            gravarFilaRetry(token, pendentes);
            atualizarUI(`Configure URL/Token (${pendentes.length} pend.)`);
            return;
        }

        if (typeof GM_xmlhttpRequest !== 'function') {
            const pendentes = mesclarFilaRetry(lerFilaRetry(token), lista);
            gravarFilaRetry(token, pendentes);
            atualizarUI('GM_xmlhttpRequest indisponível');
            return;
        }

        // Incorpora eventuais pendentes anteriores em 1 único lote silencioso
        const filaAtual = lerFilaRetry(token);
        const loteCompleto = mesclarFilaRetry(filaAtual, lista);
        const envelope = montarEnvelopeExportacao(loteCompleto);
        const chavesEnviadas = new Set(envelope.items.map(chaveRegistro));

        GM_xmlhttpRequest({
            method: 'POST',
            url: endpointUrl,
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            data: JSON.stringify(envelope),
            timeout: 12000,
            onload(res) {
                if (res.status >= 200 && res.status < 300) {
                    // Remove itens confirmados: em operação normal, storage local fica vazio!
                    const restante = lerFilaRetry(token).filter(r => !chavesEnviadas.has(chaveRegistro(r)));
                    gravarFilaRetry(token, restante);
                    enviadasSessao += lista.length;
                    atualizarUI(
                        origem === 'classificacao'
                            ? `✓ Classificação sincronizada`
                            : `✓ Sincronizado (+${lista.length})`
                    );
                    return;
                }
                const pendentes = mesclarFilaRetry(lerFilaRetry(token), lista);
                gravarFilaRetry(token, pendentes);
                atualizarUI(
                    res.status === 401
                        ? '⚠ Token inválido/revogado'
                        : `⚠ Erro ${res.status} (${pendentes.length} pend.)`
                );
            },
            onerror() {
                const pendentes = mesclarFilaRetry(lerFilaRetry(token), lista);
                gravarFilaRetry(token, pendentes);
                atualizarUI(`⚠ Sem conexão (${pendentes.length} pend.)`);
            },
            ontimeout() {
                const pendentes = mesclarFilaRetry(lerFilaRetry(token), lista);
                gravarFilaRetry(token, pendentes);
                atualizarUI(`⚠ Timeout (${pendentes.length} pend.)`);
            }
        });
    }

    function reenviarPendentes() {
        const { token } = lerConfig();
        const pendentes = lerFilaRetry(token);
        if (pendentes.length === 0) {
            atualizarUI('Sem pendentes');
            return;
        }
        enviarLoteParaApp(pendentes, 'retry');
    }

    function baixarBackupPendentes() {
        const { token } = lerConfig();
        const pendentes = lerFilaRetry(token);
        const envelope = montarEnvelopeExportacao(pendentes);
        const blob = new Blob([JSON.stringify(envelope, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${dataLocalHoje()}_respostas_pendentes.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        atualizarUI(`Backup (${envelope.items.length} pend.)`);
    }

    // 5. INTERCEPTAÇÃO 100% PASSIVA (somente leitura via response.clone)
    const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;

    const originalFetch = pageWin.fetch;
    pageWin.fetch = async function (...args) {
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

    const originalOpen = pageWin.XMLHttpRequest.prototype.open;
    const originalSend = pageWin.XMLHttpRequest.prototype.send;

    pageWin.XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        this._grUrl = String(url || '');
        return originalOpen.apply(this, [method, url, ...rest]);
    };

    pageWin.XMLHttpRequest.prototype.send = function (...args) {
        this.addEventListener('load', function () {
            if (this.status < 200 || this.status >= 300) return;
            if (!this._grUrl || !this._grUrl.includes('/bff/questions/')) return;
            try {
                let data = null;
                if (this.responseType === 'json') {
                    data = this.response;
                } else if (this.responseText) {
                    data = JSON.parse(this.responseText);
                }
                if (data) rotearPayload(this._grUrl, data);
            } catch (_) {}
        });
        return originalSend.apply(this, args);
    };

    function obterCadernoAtivo() {
        const m = location.pathname.match(/\/cadernos\/([a-f0-9-]{8,})/i);
        if (m) return m[1].toLowerCase();
        if (cadernoDaRota.id && cadernoDaRota.rota === location.pathname) {
            return cadernoDaRota.id;
        }
        return null;
    }

    // 6. FILTRO DE PASTAS/LISTAS IGNORADAS (EX.: "MEL")
    function ehNomePastaIgnorado(nome) {
        if (!nome || typeof nome !== 'string') return false;
        const norm = normalizar(nome);
        return PASTAS_IGNORADAS.some(p => norm === p);
    }

    function ehPathIgnorado(pathStr) {
        if (!pathStr || typeof pathStr !== 'string') return false;
        const segmentos = pathStr.split(/[./\\>|]+/).map(s => normalizar(s)).filter(Boolean);
        return PASTAS_IGNORADAS.some(p => segmentos.includes(p));
    }

    function lerSet(chave) {
        const raw = gmGet(chave, []);
        return new Set(Array.isArray(raw) ? raw.map(x => String(x).toLowerCase()) : []);
    }

    function gravarSet(chave, set) {
        gmSet(chave, [...set]);
    }

    function lerListasIgnoradas() { return lerSet(IGNORED_LISTS_KEY); }
    function lerPastasIgnoradas() { return lerSet(IGNORED_FOLDERS_KEY); }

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
        const set = lerListasIgnoradas();
        set.delete(listaId.toLowerCase());
        gravarSet(IGNORED_LISTS_KEY, set);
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
                } else {
                    registrarListaIgnorada(idStr);
                }
            }

            if (Array.isArray(no.subitems)) {
                for (const sub of no.subitems) visitarNo(sub, ignorarEsteRamo, depth + 1, visitados);
            }
        }

        visitarNo(data?.data?.items ?? data?.data ?? data, herdouIgnorado);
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
            atualizarUI('Lista ignorada');
        }
    }

    // 7. CACHE EM MEMÓRIA DE METADADOS E ROTEAMENTO PASSIVO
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

    function registrarDebug(urlStr) {
        const chave = String(urlStr || '').split('?')[0];
        if (debugBuffer.size >= 15 && !debugBuffer.has(chave)) {
            debugBuffer.delete(debugBuffer.keys().next().value);
        }
        debugBuffer.set(chave, new Date().toISOString());
    }

    function rotearPayload(url, data) {
        registrarDebug(url);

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
                atualizarUI('Lista ignorada');
                return;
            }

            const nomeCaderno = cacheCadernos.get(cadernoId) || null;
            const lote = [];

            itens.forEach(item => {
                const us = item?.user_solution;
                if (!us || typeof us.is_correct !== 'boolean') return;

                const meta = cacheMetadados.get(String(item.id)) || {};
                const infoData = parsearDataResposta(us.created_at || us.answered_at || us.updated_at || null);
                lote.push({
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
                });
            });

            // 1 único envio em lote por caderno (zero rajada de requisições)
            if (lote.length > 0) enviarLoteParaApp(lote, 'caderno');
            return;
        }

        const matchResposta = url.match(REGEX_RESPOSTA_INDIVIDUAL);
        if (matchResposta) {
            const idQuestao = String(matchResposta[1]);
            const payload = (data && typeof data.data === 'object') ? data.data : data;
            if (typeof payload?.is_correct !== 'boolean') return;

            const cadernoId = obterCadernoAtivo();
            if (cadernoEstaIgnorado(cadernoId)) {
                atualizarUI('Lista ignorada');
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

            alvoAtivo = reg;
            if (!reg.acertou) {
                filaClassificacaoSessao.push(reg);
            }
            enviarLoteParaApp([reg], 'resposta');
            return;
        }

        const container = data?.data ?? data;
        if (Array.isArray(container)) container.forEach(guardarMetadados);
        else if (container && typeof container === 'object') guardarMetadados(container);
    }

    function classificarAtiva(motivo) {
        if (!alvoAtivo && filaClassificacaoSessao.length > 0) {
            alvoAtivo = filaClassificacaoSessao[filaClassificacaoSessao.length - 1];
        }
        if (!alvoAtivo) return;

        const atualizado = { ...alvoAtivo, motivo };
        const idx = filaClassificacaoSessao.findIndex(r => chaveRegistro(r) === chaveRegistro(atualizado));
        if (idx >= 0) filaClassificacaoSessao.splice(idx, 1);

        alvoAtivo = filaClassificacaoSessao.length > 0
            ? filaClassificacaoSessao[filaClassificacaoSessao.length - 1]
            : null;

        enviarLoteParaApp([atualizado], 'classificacao');
    }

    // 8. INTERFACE FLUTUANTE ARRASTÁVEL (PC + CELULAR) COM ⚙ CONFIG
    function limitarPosicao(left, top, largura, altura) {
        const maxLeft = Math.max(MARGIN_PX, window.innerWidth - largura - MARGIN_PX);
        const maxTop = Math.max(MARGIN_PX, window.innerHeight - altura - MARGIN_PX);
        return {
            left: Math.min(Math.max(MARGIN_PX, left), maxLeft),
            top: Math.min(Math.max(MARGIN_PX, top), maxTop)
        };
    }

    function lerPosicaoSalva() {
        const pos = gmGet(UI_POS_KEY, null);
        if (pos && typeof pos.left === 'number' && typeof pos.top === 'number') return pos;
        return null;
    }

    function salvarPosicao(left, top) {
        gmSet(UI_POS_KEY, { left: Math.round(left), top: Math.round(top) });
    }

    function obterPosicaoPadraoFab(largura, altura) {
        return limitarPosicao(window.innerWidth - largura - 16, window.innerHeight - altura - 96, largura, altura);
    }

    function aplicarPosicao(el, left, top, fallbackW, fallbackH) {
        const pos = limitarPosicao(left, top, el.offsetWidth || fallbackW, el.offsetHeight || fallbackH);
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
        const barW = bar.offsetWidth || 280;
        const barH = bar.offsetHeight || 190;
        const naMetadeDireita = (base.left + fabSize.w / 2) > (window.innerWidth / 2);
        const naMetadeInferior = (base.top + fabSize.h / 2) > (window.innerHeight / 2);
        aplicarPosicao(
            bar,
            naMetadeDireita ? (base.left + fabSize.w - barW) : base.left,
            naMetadeInferior ? (base.top + fabSize.h - barH) : base.top,
            barW,
            barH
        );
    }

    function manterUINaTela() {
        if (menuAberto) {
            const bar = document.getElementById('medtracker-bar');
            if (!bar) return;
            const rect = bar.getBoundingClientRect();
            aplicarPosicao(bar, rect.left, rect.top, bar.offsetWidth || 280, bar.offsetHeight || 190);
        } else {
            posicionarFab();
        }
    }

    function habilitarArraste(handleEl, targetEl, options = {}) {
        handleEl.addEventListener('pointerdown', (e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            if (handleEl !== targetEl && e.target.closest('button, input')) return;

            const rect = targetEl.getBoundingClientRect();
            const startX = e.clientX;
            const startY = e.clientY;
            let moveu = false;

            handleEl.style.cursor = 'grabbing';
            try { handleEl.setPointerCapture(e.pointerId); } catch (_) {}

            function onMove(ev) {
                const dx = ev.clientX - startX;
                const dy = ev.clientY - startY;
                if (!moveu && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) moveu = true;
                if (moveu) {
                    ev.preventDefault();
                    aplicarPosicao(targetEl, rect.left + dx, rect.top + dy, rect.width, rect.height);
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
                if (moveu && options.onDragEnd) options.onDragEnd(targetEl.getBoundingClientRect());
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
        fab.title = 'Gerador de Revisão · Clique para abrir · Arraste para mover';
        fab.style.cssText = 'position:fixed;bottom:96px;right:16px;z-index:2147483647;background:#1e1e2e;color:#a6e3a1;border:1px solid #45475a;padding:8px 12px;border-radius:20px;font-family:sans-serif;font-size:12px;font-weight:bold;cursor:grab;touch-action:none;user-select:none;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:flex;align-items:center;gap:6px;';
        fab.innerHTML = '<span>MT</span><span id="mt-fab-badge" style="background:#f38ba8;color:#111;padding:1px 6px;border-radius:10px;font-size:11px;display:none;">0</span>';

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
        bar.style.cssText = 'position:fixed;bottom:96px;right:16px;z-index:2147483647;background:#1e1e2e;color:#fff;padding:10px;border-radius:8px;font-family:sans-serif;font-size:12px;box-shadow:0 4px 12px rgba(0,0,0,0.3);display:none;flex-direction:column;gap:6px;min-width:280px;';

        bar.innerHTML = `
            <div id="mt-header" title="Arraste para mover" style="display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:grab;touch-action:none;user-select:none;">
                <span id="mt-status" style="font-weight:bold;color:#a6e3a1;">Coletor v${COLLECTOR_VERSION}</span>
                <div style="display:flex;align-items:center;gap:4px;">
                    <button id="mt-toggle-cfg" title="Configurar URL e Token" style="background:#313244;color:#cdd6f4;border:1px solid #45475a;border-radius:4px;cursor:pointer;font-size:11px;padding:2px 6px;">⚙ Config</button>
                    <button id="mt-minimize" title="Recolher" style="background:transparent;color:#cdd6f4;border:none;cursor:pointer;font-size:14px;font-weight:bold;padding:0 4px;">—</button>
                </div>
            </div>
            <div id="mt-cfg-box" style="display:none;flex-direction:column;gap:4px;background:#181825;padding:8px;border-radius:6px;border:1px solid #45475a;">
                <div style="display:flex;gap:4px;">
                    <button id="mt-preset-prod" type="button" style="flex:1;background:#313244;color:#89b4fa;border:1px solid #45475a;padding:3px;border-radius:4px;cursor:pointer;font-size:10px;">Produção (Vercel)</button>
                    <button id="mt-preset-dev" type="button" style="flex:1;background:#313244;color:#f9e2af;border:1px solid #45475a;padding:3px;border-radius:4px;cursor:pointer;font-size:10px;">Local (localhost)</button>
                </div>
                <input id="mt-cfg-url" type="url" placeholder="https://gerador-revisao.vercel.app/api/coletor/respostas" style="padding:5px;border-radius:4px;border:1px solid #45475a;background:#11111b;color:#fff;font-size:11px;" />
                <input id="mt-cfg-token" type="password" placeholder="Token Pessoal (gr_...)" style="padding:5px;border-radius:4px;border:1px solid #45475a;background:#11111b;color:#fff;font-size:11px;" />
                <button id="mt-cfg-save" style="background:#a6e3a1;color:#111;border:none;padding:5px;border-radius:4px;cursor:pointer;font-weight:bold;font-size:11px;">Salvar conexão</button>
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
                <button id="mt-ignore-list" style="flex:1;background:#45475a;color:#fff;border:none;padding:5px;border-radius:4px;cursor:pointer;font-size:11px;display:none;">Ignorar lista</button>
                <button id="mt-retry" style="flex:1;background:#f9e2af;color:#111;border:none;padding:5px;border-radius:4px;cursor:pointer;font-size:11px;font-weight:bold;display:none;">Reenviar (0)</button>
                <button id="mt-backup" style="background:#313244;color:#cdd6f4;border:1px solid #45475a;padding:5px 8px;border-radius:4px;cursor:pointer;font-size:11px;display:none;">JSON</button>
            </div>
        `;

        bar.querySelectorAll('button[data-m]').forEach(btn => {
            btn.style.cssText = 'background:#313244;color:#fff;border:1px solid #45475a;padding:4px 6px;border-radius:4px;cursor:pointer;';
            btn.onclick = () => classificarAtiva(btn.dataset.m);
        });

        bar.querySelector('#mt-minimize').onclick = () => alternarMenu(false);
        bar.querySelector('#mt-ignore-list').onclick = alternarIgnorarCadernoAtual;
        bar.querySelector('#mt-retry').onclick = reenviarPendentes;
        bar.querySelector('#mt-backup').onclick = baixarBackupPendentes;

        bar.querySelector('#mt-toggle-cfg').onclick = () => {
            configAberta = !configAberta;
            const box = bar.querySelector('#mt-cfg-box');
            if (configAberta) {
                const cfg = lerConfig();
                bar.querySelector('#mt-cfg-url').value = cfg.endpointUrl;
                bar.querySelector('#mt-cfg-token').value = cfg.token;
                box.style.display = 'flex';
            } else {
                box.style.display = 'none';
            }
            manterUINaTela();
        };

        bar.querySelector('#mt-preset-prod').onclick = () => {
            bar.querySelector('#mt-cfg-url').value = PROD_ENDPOINT_URL;
        };
        bar.querySelector('#mt-preset-dev').onclick = () => {
            bar.querySelector('#mt-cfg-url').value = DEV_ENDPOINT_URL;
        };

        bar.querySelector('#mt-cfg-save').onclick = () => {
            const url = bar.querySelector('#mt-cfg-url').value;
            const tok = bar.querySelector('#mt-cfg-token').value;
            salvarConfig(url, tok);
            configAberta = false;
            bar.querySelector('#mt-cfg-box').style.display = 'none';
            atualizarUI('✓ Conexão salva');
            reenviarPendentes();
        };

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

        habilitarArraste(bar.querySelector('#mt-header'), bar, {
            onDragEnd(rect) {
                const naMetadeDireita = (rect.left + rect.width / 2) > (window.innerWidth / 2);
                const naMetadeInferior = (rect.top + rect.height / 2) > (window.innerHeight / 2);
                const pos = limitarPosicao(
                    naMetadeDireita ? (rect.right - fabSize.w) : rect.left,
                    naMetadeInferior ? (rect.bottom - fabSize.h) : rect.top,
                    fabSize.w,
                    fabSize.h
                );
                salvarPosicao(pos.left, pos.top);
            }
        });

        posicionarFab();
        const cfg = lerConfig();
        atualizarUI(cfg.endpointUrl && cfg.token ? `Coletor v${COLLECTOR_VERSION} pronto` : 'Configure ⚙ URL e Token');
        window.addEventListener('resize', manterUINaTela);
    }

    function atualizarUI(msg) {
        const statusEl = document.getElementById('mt-status');
        const fabBadge = document.getElementById('mt-fab-badge');
        const alvoEl = document.getElementById('mt-alvo');
        const ignoreBtn = document.getElementById('mt-ignore-list');
        const retryBtn = document.getElementById('mt-retry');
        const backupBtn = document.getElementById('mt-backup');

        if (statusEl && msg) statusEl.textContent = msg;

        const { token } = lerConfig();
        const qtdRetry = lerFilaRetry(token).length;
        const qtdBadge = filaClassificacaoSessao.length + qtdRetry;

        if (fabBadge) {
            fabBadge.textContent = String(qtdBadge);
            fabBadge.style.display = qtdBadge > 0 ? 'inline-block' : 'none';
        }
        if (retryBtn && backupBtn) {
            retryBtn.textContent = `Reenviar (${qtdRetry})`;
            retryBtn.style.display = qtdRetry > 0 ? 'inline-block' : 'none';
            backupBtn.style.display = qtdRetry > 0 ? 'inline-block' : 'none';
        }
        if (alvoEl) {
            alvoEl.textContent = alvoAtivo
                ? `Classificar #${alvoAtivo.id_questao} · Enviadas: ${enviadasSessao}`
                : `Sincronizado · Sessão: ${enviadasSessao}`;
        }
        if (ignoreBtn) {
            const cadernoAtivo = obterCadernoAtivo();
            if (cadernoAtivo) {
                const ignorada = lerListasIgnoradas().has(cadernoAtivo);
                ignoreBtn.style.display = 'inline-block';
                ignoreBtn.textContent = ignorada ? 'Reativar lista' : 'Ignorar lista';
            } else {
                ignoreBtn.style.display = 'none';
            }
        }
        manterUINaTela();
    }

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
