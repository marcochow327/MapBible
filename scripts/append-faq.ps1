param(
    [Parameter(Mandatory = $true)]
    [string]$RowsJsonPath
)

$ErrorActionPreference = 'Stop'

$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($token)) {
    throw 'Set MAPBIBLE_SHEETS_SCRIPT_URL and MAPBIBLE_SHEETS_TOKEN before running.'
}
if (-not (Test-Path -LiteralPath $RowsJsonPath)) {
    throw "Rows JSON file not found: $RowsJsonPath"
}

$raw = [System.IO.File]::ReadAllText($RowsJsonPath, [System.Text.Encoding]::UTF8).Trim()
$null = $raw | ConvertFrom-Json
if (-not ($raw.StartsWith('[') -and $raw.EndsWith(']'))) {
    throw 'Rows JSON file must contain a top-level JSON array.'
}

$tokenJson = ConvertTo-Json -InputObject $token -Compress
$json = '{"token":' + $tokenJson + ',"sheetName":"FAQ","mode":"append","rows":' + $raw + '}'
$tmpFile = [System.IO.Path]::GetTempFileName()
try {
    [System.IO.File]::WriteAllText($tmpFile, $json, (New-Object System.Text.UTF8Encoding($false)))
    $resp = curl.exe -s -L -H "Content-Type: application/json; charset=utf-8" --data-binary "@$tmpFile" $endpoint
    Write-Output $resp
} finally {
    if (Test-Path -LiteralPath $tmpFile) { Remove-Item -LiteralPath $tmpFile -Force }
}
