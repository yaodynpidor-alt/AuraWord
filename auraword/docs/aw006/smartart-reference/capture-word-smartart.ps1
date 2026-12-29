# Requires: Windows 10/11 + Microsoft Word Desktop (COM automation)
# Purpose: Generate Word-native SmartArt reference screenshots into -OutDir without touching user documents.
param(
  [string]$OutDir = "$PSScriptRoot\captures"
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$catalogPath = Join-Path $PSScriptRoot "catalog.json"
$catalog = Get-Content $catalogPath -Raw | ConvertFrom-Json

$word = $null
try {
  $word = New-Object -ComObject Word.Application
  $word.Visible = $false
  $word.DisplayAlerts = 0
  foreach ($item in $catalog.layouts | Where-Object { $_.origin -eq "word-mapped" }) {
    $doc = $word.Documents.Add()
    try {
      $saLayout = $word.SmartArtLayouts | Where-Object { $_.Id -like "*$($item.wordId)" } | Select-Object -First 1
      if (-not $saLayout) {
        Write-Warning "Word SmartArt layout not found for $($item.id) ($($item.wordId))"
        continue
      }
      $shape = $doc.Shapes.AddSmartArt($saLayout, 72, 72, 432, 270)
      $safe = $item.id -replace '[^a-zA-Z0-9_-]', '_'
      $pdfPath = Join-Path $OutDir "$safe.pdf"
      $doc.ExportAsFixedFormat($pdfPath, 17)
      Write-Host "Captured $safe -> $pdfPath"
    } finally {
      $doc.Close(0)
    }
  }
} finally {
  if ($word) { $word.Quit(0) }
}
