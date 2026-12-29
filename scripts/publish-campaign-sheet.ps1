param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('Script', 'Map')]
    [string]$SheetName
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName Microsoft.VisualBasic

$projectRoot = Split-Path -Parent $PSScriptRoot
$dataPath = Join-Path $projectRoot ("public\data\{0}.csv" -f $SheetName.ToLowerInvariant())
$endpoint = $env:MAPBIBLE_SHEETS_SCRIPT_URL
$token = $env:MAPBIBLE_SHEETS_TOKEN
if ([string]::IsNullOrWhiteSpace($endpoint) -or [string]::IsNullOrWhiteSpace($token)) {
    throw 'Set MAPBIBLE_SHEETS_SCRIPT_URL and MAPBIBLE_SHEETS_TOKEN locally first.'
}
if (-not (Test-Path -LiteralPath $dataPath)) {
    throw "Campaign sheet snapshot not found: $dataPath"
}

$feedUrls = @{
    Script = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1737040092&single=true&output=csv'
    Map = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vTNtIbpV0yFVQoygyhcQXteN-qZ3xLF5j1k5JvfZULBdWi1SbrK8iEebifXUsLCDarKeU2z47SOoU4B/pub?gid=1894431841&single=true&output=csv'
}
$expectedHeaders = @{
    Script = @(
        'schema_version', 'battle_id', 'battle_name', 'row_type', 'key', 'step', 'trigger',
        'speaker', 'role', 'focus_target', 'title', 'text', 'choice_a', 'choice_b', 'choice_c',
        'choice_d', 'consequence_a', 'consequence_b', 'consequence_c', 'consequence_d',
        'reference', 'auto_consequence'
    )
    Map = @(
        'schema_version', 'battle_id', 'map_id', 'row_type', 'key', 'value', 'x', 'y',
        'terrain_type', 'label', 'asset_url'
    )
}

$records = @(Import-Csv -LiteralPath $dataPath -Encoding UTF8)
if ($records.Count -eq 0) {
    throw "Refusing to publish an empty $SheetName sheet."
}
$headers = @($records[0].PSObject.Properties | ForEach-Object { $_.Name })
if (($headers -join ',') -cne ($expectedHeaders[$SheetName] -join ',')) {
    throw "$SheetName CSV header does not match the supported schema."
}

$values = New-Object 'System.Collections.Generic.List[object]'
$values.Add([object]$headers)
foreach ($record in $records) {
    $row = @($headers | ForEach-Object { [string]$record.PSObject.Properties[$_].Value })
    if ($row.Count -ne $headers.Count) {
        throw "$SheetName CSV contains a row with an unexpected column count."
    }
    $values.Add([object]$row)
}

function Get-ColumnName([int]$Number) {
    $name = ''
    while ($Number -gt 0) {
        $Number--
        $name = [char](65 + ($Number % 26)) + $name
        $Number = [math]::Floor($Number / 26)
    }
    return $name
}

$range = "A1:$(Get-ColumnName $headers.Count)$($values.Count)"
$body = [ordered]@{
    token = $token
    sheetName = $SheetName
    mode = 'update'
    range = $range
    values = $values.ToArray()
}
$json = ConvertTo-Json -InputObject $body -Depth 10 -Compress
$tempFile = Join-Path $env:TEMP ([guid]::NewGuid().ToString() + '.json')
try {
    [System.IO.File]::WriteAllText($tempFile, $json, (New-Object System.Text.UTF8Encoding($false)))
    $responseText = & curl.exe -sS -L $endpoint `
        -H 'Content-Type: application/json' `
        --data-binary ('@' + $tempFile)
    if ($LASTEXITCODE -ne 0) {
        throw "curl.exe failed with exit code $LASTEXITCODE."
    }
    try {
        $response = $responseText | ConvertFrom-Json
    } catch {
        throw "Apps Script returned a non-JSON response: $responseText"
    }
    if ($response.ok -ne $true) {
        throw "Apps Script rejected the update: $responseText"
    }

    $readbackVerified = $false
    $lastReadbackError = ''
    for ($attempt = 1; $attempt -le 6; $attempt++) {
        $csvReader = $null
        $csvParser = $null
        try {
            $verifyUrl = $feedUrls[$SheetName] + '&verify=' + [guid]::NewGuid().ToString('N')
            $remoteCsv = (Invoke-WebRequest -Uri $verifyUrl -UseBasicParsing -Headers @{ 'Cache-Control' = 'no-cache' }).Content
            $csvReader = New-Object System.IO.StringReader($remoteCsv)
            $csvParser = New-Object Microsoft.VisualBasic.FileIO.TextFieldParser($csvReader)
            $csvParser.TextFieldType = [Microsoft.VisualBasic.FileIO.FieldType]::Delimited
            $csvParser.SetDelimiters(',')
            $csvParser.HasFieldsEnclosedInQuotes = $true
            $remoteHeaders = $csvParser.ReadFields()
            $remoteRecords = New-Object 'System.Collections.Generic.List[object]'
            while (-not $csvParser.EndOfData) {
                $remoteRecords.Add($csvParser.ReadFields())
            }
            if (($remoteHeaders -join ',') -cne ($headers -join ',')) {
                throw "Published $SheetName CSV headers do not match the submitted snapshot."
            }
            if ($remoteRecords.Count -ne $records.Count) {
                throw "Published $SheetName CSV has $($remoteRecords.Count) rows; expected $($records.Count)."
            }
            for ($i = 0; $i -lt $records.Count; $i++) {
                for ($columnIndex = 0; $columnIndex -lt $headers.Count; $columnIndex++) {
                    $header = $headers[$columnIndex]
                    $expected = [string]$records[$i].PSObject.Properties[$header].Value
                    $actual = [string]$remoteRecords[$i][$columnIndex]
                    if ($expected -cne $actual) {
                        throw "Published $SheetName CSV differs at data row $($i + 2), column '$header'."
                    }
                }
            }
            $readbackVerified = $true
        } catch {
            $lastReadbackError = $_.Exception.Message
        } finally {
            if ($csvParser) {
                $csvParser.Close()
            }
            if ($csvReader) {
                $csvReader.Dispose()
            }
        }
        if ($readbackVerified) {
            break
        }
        if ($attempt -lt 6) {
            Start-Sleep -Seconds 2
        }
    }
    if (-not $readbackVerified) {
        throw "Unable to verify published $SheetName CSV after 6 attempts. $lastReadbackError"
    }

    [PSCustomObject]@{
        Sheet = $SheetName
        Range = $range
        DataRows = $records.Count
        VerifiedReadback = $true
    }
} finally {
    if (Test-Path -LiteralPath $tempFile) {
        Remove-Item -LiteralPath $tempFile -Force
    }
}
