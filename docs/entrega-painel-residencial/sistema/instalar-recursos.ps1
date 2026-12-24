# Copiar os recursos do kit para a pasta config montada na estação.
param([Parameter(Mandatory=$true)][string]$ConfigHA)
$ErrorActionPreference = 'Stop'
$origem = Join-Path $PSScriptRoot 'www/voice-casa/v2'
$raiz = (Resolve-Path -LiteralPath $ConfigHA).Path
if (-not (Test-Path -LiteralPath (Join-Path $raiz 'configuration.yaml') -PathType Leaf)) {
    throw 'Selecione a pasta config do Home Assistant que contém configuration.yaml.'
}
$destino = Join-Path $raiz 'www/voice-casa/v2'
$arquivos = @('voice-casa.js','soft.css')
foreach ($nome in $arquivos) {
    $novo = Get-FileHash -LiteralPath (Join-Path $origem $nome)
    $atual = Join-Path $destino $nome
    if ((Test-Path -LiteralPath $atual) -and (Get-FileHash -LiteralPath $atual).Hash -ne $novo.Hash) {
        throw "Versão divergente em $atual. Preserve a versão existente antes de atualizar."
    }
}
[IO.Directory]::CreateDirectory($destino) | Out-Null
foreach ($nome in $arquivos) {
    $alvo = Join-Path $destino $nome
    if (-not (Test-Path -LiteralPath $alvo)) { [IO.File]::Copy((Join-Path $origem $nome),$alvo,$false) }
}
Write-Output 'Recursos locais instalados. Siga INSTALAR.md para registrar o módulo e ativar o painel no Home Assistant.'
