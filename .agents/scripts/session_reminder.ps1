# Hook de SessionStart (opt-in via .agents/hooks.json)
# Emite lembrete de governança no início da sessão em formato protojson (camelCase).

$payload = @{
    injectSteps = @(
        @{
            systemMessage = @{
                systemMessage = "Governança MedTracker ativa: consulte docs/STATUS.md e docs/specs/ antes de propor ou executar alterações de código."
            }
        }
    )
}

$payload | ConvertTo-Json -Depth 6 -Compress
