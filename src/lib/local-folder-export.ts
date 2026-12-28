/**
 * Exportação local de prompts socráticos (exclusivo Admin) para `sessoes-socraticas/prompts/`.
 * Usa a File System Access API do navegador (Chrome/Edge) com persistência em IndexedDB
 * e faz fallback automático para download padrão `.md` quando indisponível ou não vinculada.
 */

const DB_NAME = "gr_admin_local_fs";
const STORE_NAME = "handles";
const HANDLE_KEY = "socratic_prompts_dir";
const HANDLE_ROOT_KEY = "socratic_root_dir";

export interface MinimalWritable {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

export interface MinimalFileHandle {
  createWritable: () => Promise<MinimalWritable>;
}

export interface MinimalDirectoryHandle {
  name: string;
  getDirectoryHandle: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<MinimalDirectoryHandle>;
  getFileHandle?: (
    name: string,
    options?: { create?: boolean },
  ) => Promise<MinimalFileHandle>;
  queryPermission?: (descriptor?: {
    mode?: "read" | "readwrite";
  }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: {
    mode?: "read" | "readwrite";
  }) => Promise<PermissionState>;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: "read" | "readwrite";
  }) => Promise<MinimalDirectoryHandle>;
}

/**
 * Garante que a gravação vá sempre para a subpasta `prompts/`:
 * - Se o diretório selecionado já se chama `prompts`, grava diretamente nele.
 * - Caso contrário (ex.: raiz `sessoes-socraticas`), abre/cria `prompts/` dentro dele.
 */
export async function resolverDiretorioPrompts<
  T extends MinimalDirectoryHandle,
>(dirHandle: T): Promise<MinimalDirectoryHandle> {
  if (dirHandle.name.trim().toLowerCase() === "prompts") {
    return dirHandle;
  }
  return dirHandle.getDirectoryHandle("prompts", { create: true });
}

export function suportaPastaLocal(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof (window as DirectoryPickerWindow).showDirectoryPicker === "function"
  );
}

function abrirDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function lerHandlePorChave(
  key: string,
): Promise<MinimalDirectoryHandle | null> {
  if (typeof indexedDB === "undefined") return null;
  try {
    const db = await abrirDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () =>
        resolve((req.result as MinimalDirectoryHandle | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function gravarHandlePorChave(
  key: string,
  handle: MinimalDirectoryHandle | null,
): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await abrirDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const req = handle ? store.put(handle, key) : store.delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

async function lerHandleSalvo(): Promise<MinimalDirectoryHandle | null> {
  return lerHandlePorChave(HANDLE_KEY);
}

async function gravarHandleSalvo(
  handle: MinimalDirectoryHandle | null,
): Promise<void> {
  return gravarHandlePorChave(HANDLE_KEY, handle);
}

function formatarRotuloPasta(dirHandle: MinimalDirectoryHandle): string {
  return dirHandle.name.trim().toLowerCase() === "prompts"
    ? "prompts/"
    : `${dirHandle.name}/prompts/`;
}

export async function obterNomePastaPromptsVinculada(): Promise<string | null> {
  const handle = await lerHandleSalvo();
  return handle ? formatarRotuloPasta(handle) : null;
}

export async function vincularPastaPromptsLocal(): Promise<string | null> {
  if (!suportaPastaLocal()) return null;
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker!;
  const chosen = await picker({ id: "gerador-revisao-prompts", mode: "readwrite" });
  const targetDir = await resolverDiretorioPrompts(chosen);
  await gravarHandleSalvo(targetDir);
  return formatarRotuloPasta(chosen);
}

export async function desvincularPastaPromptsLocal(): Promise<void> {
  await gravarHandleSalvo(null);
}

/**
 * Solicita permissão de escrita ainda dentro do gesto de clique do usuário (se necessário),
 * antes de chamadas assíncronas ao servidor.
 */
export async function garantirPermissaoPastaVinculada(): Promise<MinimalDirectoryHandle | null> {
  const handle = await lerHandleSalvo();
  if (!handle) return null;

  try {
    const current = await handle.queryPermission?.({ mode: "readwrite" });
    if (current === "granted") return handle;
    const requested = await handle.requestPermission?.({ mode: "readwrite" });
    return requested === "granted" ? handle : null;
  } catch {
    return null;
  }
}

export function baixarArquivoMarkdown(fileName: string, content: string): void {
  const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function salvarPromptSocraticoLocal(params: {
  fileName: string;
  content: string;
  authorizedHandle?: MinimalDirectoryHandle | null;
}): Promise<{ destino: "pasta" | "download"; label: string }> {
  const handle = params.authorizedHandle ?? (await garantirPermissaoPastaVinculada());

  if (handle && typeof handle.getFileHandle === "function") {
    try {
      const targetDir = await resolverDiretorioPrompts(handle);
      if (typeof targetDir.getFileHandle === "function") {
        const fileHandle = await targetDir.getFileHandle(params.fileName, {
          create: true,
        });
        const writable = await fileHandle.createWritable();
        await writable.write(params.content);
        await writable.close();
        return {
          destino: "pasta",
          label: `${formatarRotuloPasta(handle)}${params.fileName}`,
        };
      }
    } catch {
      // Fallback silencioso para download padrão do navegador
    }
  }

  baixarArquivoMarkdown(params.fileName, params.content);
  return { destino: "download", label: params.fileName };
}

/**
 * Vinculação da pasta raiz `sessoes-socraticas/` (Chrome/Edge File System Access API)
 * para gravar automaticamente `conversas/<area>/` e `referencias/<area>/` ao encerrar
 * uma sessão no Preceptor IA (`P19`), mantendo a nuvem leve.
 */
export async function obterNomePastaRaizSocratica(): Promise<string | null> {
  const handle = await lerHandlePorChave(HANDLE_ROOT_KEY);
  return handle ? `${handle.name}/` : null;
}

export async function vincularPastaRaizSocratica(): Promise<string | null> {
  if (!suportaPastaLocal()) return null;
  const picker = (window as DirectoryPickerWindow).showDirectoryPicker!;
  const chosen = await picker({
    id: "gerador-revisao-sessoes-socraticas",
    mode: "readwrite",
  });
  await gravarHandlePorChave(HANDLE_ROOT_KEY, chosen);
  // Se o usuário selecionou a raiz, já garante `prompts/` também para o fluxo de Hoje
  if (chosen.name.trim().toLowerCase() !== "prompts") {
    try {
      const promptsDir = await chosen.getDirectoryHandle("prompts", {
        create: true,
      });
      await gravarHandleSalvo(promptsDir);
    } catch {
      // ignora erro secundário
    }
  }
  return `${chosen.name}/`;
}

export async function desvincularPastaRaizSocratica(): Promise<void> {
  await gravarHandlePorChave(HANDLE_ROOT_KEY, null);
}

export async function garantirPermissaoPastaRaizSocratica(): Promise<MinimalDirectoryHandle | null> {
  const handle = await lerHandlePorChave(HANDLE_ROOT_KEY);
  if (!handle) return null;
  try {
    const current = await handle.queryPermission?.({ mode: "readwrite" });
    if (current === "granted") return handle;
    const requested = await handle.requestPermission?.({ mode: "readwrite" });
    return requested === "granted" ? handle : null;
  } catch {
    return null;
  }
}

async function gravarEmSubpastas(
  root: MinimalDirectoryHandle,
  subfolders: string[],
  fileName: string,
  content: string,
): Promise<boolean> {
  let dir = root;
  for (const sub of subfolders) {
    dir = await dir.getDirectoryHandle(sub, { create: true });
  }
  if (typeof dir.getFileHandle !== "function") return false;
  const fh = await dir.getFileHandle(fileName, { create: true });
  const w = await fh.createWritable();
  await w.write(content);
  await w.close();
  return true;
}

export async function salvarSessaoSocraticaLocal(params: {
  conversa: { areaPasta: string; fileName: string; content: string };
  referencias?: { areaPasta: string; fileName: string; content: string } | null;
  authorizedHandle?: MinimalDirectoryHandle | null;
}): Promise<{ destino: "pasta" | "download"; label: string }> {
  const root =
    params.authorizedHandle ?? (await garantirPermissaoPastaRaizSocratica());

  if (root) {
    try {
      const okConv = await gravarEmSubpastas(
        root,
        ["conversas", params.conversa.areaPasta],
        params.conversa.fileName,
        params.conversa.content,
      );
      let okRef = false;
      if (params.referencias) {
        okRef = await gravarEmSubpastas(
          root,
          ["referencias", params.referencias.areaPasta],
          params.referencias.fileName,
          params.referencias.content,
        );
      }
      if (okConv) {
        return {
          destino: "pasta",
          label: okRef
            ? `${root.name}/conversas/${params.conversa.areaPasta}/${params.conversa.fileName} + referencias/`
            : `${root.name}/conversas/${params.conversa.areaPasta}/${params.conversa.fileName}`,
        };
      }
    } catch {
      // Fallback para download .md
    }
  }

  baixarArquivoMarkdown(params.conversa.fileName, params.conversa.content);
  return { destino: "download", label: params.conversa.fileName };
}
