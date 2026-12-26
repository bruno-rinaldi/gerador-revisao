interface ModulePlaceholderProps {
  title: string;
  description: string;
  stage: string;
}

export function ModulePlaceholder({
  title,
  description,
  stage,
}: ModulePlaceholderProps) {
  return (
    <section className="rounded-2xl border border-[#dadce0] bg-white p-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-medium text-[#202124]">{title}</h1>
        <span className="rounded-full bg-[#e8f0fe] px-3 py-1 text-xs font-medium text-[#1a73e8]">
          {stage}
        </span>
      </div>
      <p className="mt-2 text-sm text-[#5f6368]">{description}</p>
    </section>
  );
}
