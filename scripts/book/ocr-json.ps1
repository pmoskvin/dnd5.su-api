param (
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$PdfPath,

    [Parameter(Mandatory = $true, Position = 1)]
    [string]$OutPath,

    # диапазон страниц PDF, напр. "190-222" или "190,194,195"
    [Parameter(Mandatory = $true)]
    [string]$Pages,

    [string]$Language = "ru-RU",

    # ширина рендера страницы в пикселях: Size у страницы в PowerShell 5.1 приходит нулём
    [int]$Width = 2400
)

$ErrorActionPreference = "Stop"

if ($PSVersionTable.PSEdition -eq "Core") {
    $wp = "$env:WINDIR\System32\WindowsPowerShell\v1.0\powershell.exe"
    if (-not (Test-Path -LiteralPath $wp)) { throw "Windows PowerShell 5.1 not found" }
    & $wp -NoProfile -ExecutionPolicy Bypass -File $PSCommandPath `
        -PdfPath $PdfPath -OutPath $OutPath -Pages $Pages -Language $Language -Width $Width
    exit $LASTEXITCODE
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Data.Pdf.PdfPageRenderOptions, Windows.Data.Pdf, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapPixelFormat, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapAlphaMode, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Media.Ocr, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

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

$ocrEngine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($Language))
if ($null -eq $ocrEngine) { throw "OCR language '$Language' is not installed" }

$storageFile = Await-WinRT ([Windows.Storage.StorageFile]::GetFileFromPathAsync((Resolve-Path -LiteralPath $PdfPath).Path)) ([Windows.Storage.StorageFile])
$pdf = Await-WinRT ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($storageFile)) ([Windows.Data.Pdf.PdfDocument])

$pageNumbers = @()
foreach ($part in ($Pages -split ',')) {
    if ($part -match '^\s*(\d+)\s*-\s*(\d+)\s*$') {
        $pageNumbers += [int]$Matches[1]..[int]$Matches[2]
    } else {
        $pageNumbers += [int]$part.Trim()
    }
}

$result = New-Object System.Collections.Generic.List[object]

foreach ($pageNumber in $pageNumbers) {
    Write-Host "page $pageNumber" -NoNewline
    $page = $pdf.GetPage([uint32]($pageNumber - 1))
    $stream = [System.IO.MemoryStream]::new()
    $raStream = [System.IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($stream)
    $options = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
    $options.DestinationWidth = [uint32]$Width
    Await-WinRT ($page.RenderToStreamAsync($raStream, $options)) $null
    $raStream.Seek(0)
    $decoder = Await-WinRT ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($raStream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Await-WinRT ($decoder.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied)) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $ocr = Await-WinRT ($ocrEngine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])

    $lines = New-Object System.Collections.Generic.List[object]
    foreach ($line in $ocr.Lines) {
        $words = @($line.Words | ForEach-Object {
            $wr = $_.BoundingRect
            @{ t = $_.Text; x = [Math]::Round($wr.X, 1); y = [Math]::Round($wr.Y, 1); w = [Math]::Round($wr.Width, 1); h = [Math]::Round($wr.Height, 1) }
        })
        $minX = 1e9; $minY = 1e9; $maxX = 0.0; $maxY = 0.0
        foreach ($wd in $words) {
            if ($wd.x -lt $minX) { $minX = $wd.x }
            if ($wd.y -lt $minY) { $minY = $wd.y }
            if ($wd.x + $wd.w -gt $maxX) { $maxX = $wd.x + $wd.w }
            if ($wd.y + $wd.h -gt $maxY) { $maxY = $wd.y + $wd.h }
        }
        if (-not $words.Count) { $minX = 0; $minY = 0 }
        $lines.Add(@{
            t = $line.Text
            x = [Math]::Round($minX, 1); y = [Math]::Round($minY, 1)
            w = [Math]::Round($maxX - $minX, 1); h = [Math]::Round($maxY - $minY, 1)
            words = $words
        })
    }
    $result.Add(@{ page = $pageNumber; width = $bitmap.PixelWidth; height = $bitmap.PixelHeight; lines = $lines })
    Write-Host " -> $($lines.Count) lines"
    $bitmap.Dispose(); $stream.Dispose(); $page.Dispose()
    [GC]::Collect(); [GC]::WaitForPendingFinalizers()
}

$json = '[' + (($result | ForEach-Object { $_ | ConvertTo-Json -Depth 6 -Compress }) -join ',') + ']'
[System.IO.File]::WriteAllText($OutPath, $json, (New-Object System.Text.UTF8Encoding($false)))
Write-Host "saved $OutPath"
