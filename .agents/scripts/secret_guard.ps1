# Hook de PreToolUse (opt-in via .agents/hooks.json)
# Bloqueia escrita acidental de arquivos sensíveis (.env, chaves privadas, credenciais Google).

$rawInput = [Console]::In.ReadToEnd()
if ([string]::IsNullOrWhiteSpace($rawInput)) {
    '{"decision":"allow"}'
    exit 0
}

try {
    $data = $rawInput | ConvertFrom-Json
    $targetPath = ""
    if ($data.toolCall -and $data.toolCall.args -and $data.toolCall.args.Path) {
        $targetPath = [string]$data.toolCall.args.Path
    }

    if ($targetPath -match '(^|[\\/])(\.env($|\.(?!example))|credentials\.json|token\.json|.*\.(pem|key))$') {
        $response = @{
            decision = "ask"
            reason   = "Arquivo sensível detectado ($targetPath). Confirme explicitamente antes de gravar segredos ou credenciais."
        }
        $response | ConvertTo-Json -Compress
        exit 0
    }
} catch {
    # Fail-open em erro de parsing para não travar o fluxo
}

'{"decision":"allow"}'
