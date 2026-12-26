import { ModulePlaceholder } from "@/components/module-placeholder";
import { requireUser } from "@/lib/auth";

export default async function ImportarPage() {
  const user = await requireUser();

  return (
    <ModulePlaceholder
      title="Central de Importação"
      description={
        user.role === "admin"
          ? "Upload com prévia e idempotência para seu JSON individual de respostas (SPEC-005) e para o CSV compartilhado de provas antigas (SPEC-006)."
          : "Upload com prévia e idempotência para o seu JSON individual de respostas (SPEC-005)."
      }
      stage="Estágio 3 / 5"
    />
  );
}
