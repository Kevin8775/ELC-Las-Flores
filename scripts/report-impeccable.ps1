# Regenera los reportes de impeccable con un resumen explicito.
# La herramienta no imprime su linea de resumen cuando no hay hallazgos,
# asi que la escribimos nosotros junto a la salida cruda.
$ErrorActionPreference = "Continue"

function Run-Report($target, $outFile) {
  $raw = cmd /c "npx impeccable detect $target 2>&1"
  $hasFindings = ($raw | Select-String -Pattern "anti-pattern|advisory notes").Count -gt 0
  $summary = if ($hasFindings) { "Ver salida cruda abajo." } else {
    "LIMPIO: 0 anti-patterns, 0 advisories (la herramienta omite su resumen sin hallazgos)."
  }
  $header = @(
    "# impeccable detect $target",
    "# $($summary)",
    "# fecha: $(Get-Date -Format 'yyyy-MM-dd HH:mm')",
    ""
  )
  Set-Content -Path $outFile -Value ($header + $raw) -Encoding utf8
  Write-Output "$outFile -> $summary"
}

Run-Report "http://localhost:3000" "reports\impeccable-after.txt"
Run-Report "src/" "reports\impeccable-src-after.txt"
