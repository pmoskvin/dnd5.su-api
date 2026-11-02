param (
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$PdfPath,

    [Parameter(Mandatory = $true, Position = 1)]
    [string]$OutDir,

    [int]$Width = 1000
)

$ErrorActionPreference = "Stop"

if ($PSVersionTable.PSEdition -eq "Core") {
    $wp = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
    & $wp -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath -PdfPath $PdfPath -OutDir $OutDir -Width $Width
    exit $LASTEXITCODE
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]

function Await-WinRT($operation, [Type]$resultType) {
    $methods = [System.WindowsRuntimeSystemExtensions].GetMethods() |
        Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
    if ($null -eq $resultType) {
        $m = $methods | Where-Object { -not $_.IsGenericMethodDefinition } | Select-Object -First 1
        $task = $m.Invoke($null, [object[]]@($operation))
        $task.GetAwaiter().GetResult()
        return $null
    }
    $m = $methods | Where-Object { $_.IsGenericMethodDefinition -and $_.GetGenericArguments().Count -eq 1 } | Select-Object -First 1
    $m = $m.MakeGenericMethod($resultType)
    $task = $m.Invoke($null, [object[]]@($operation))
    return $task.GetAwaiter().GetResult()
}

New-Item -ItemType Directory -Force $OutDir | Out-Null
$storageFile = Await-WinRT ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path -LiteralPath $PdfPath).Path)) ([Windows.Storage.StorageFile])
$pdf = Await-WinRT ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($storageFile)) ([Windows.Data.Pdf.PdfDocument])

for ($i = 0; $i -lt $pdf.PageCount; $i++) {
    $page = $pdf.GetPage([uint32]$i)
    $file = Join-Path $OutDir ('{0:d3}.png' -f ($i + 1))
    $stream = [System.IO.File]::Create($file)
    $raStream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($stream)
    $options = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
    $options.DestinationWidth = [uint32]$Width
    Await-WinRT ($page.RenderToStreamAsync($raStream, $options)) $null
    $stream.Dispose(); $page.Dispose()
    if ($i % 20 -eq 0) { Write-Host "page $($i + 1)" }
    [GC]::Collect()
}
Write-Host "saved $($pdf.PageCount)"
