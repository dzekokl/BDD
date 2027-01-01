# run_all.ps1 : lance tous les scénarios navigateur (serveur déjà démarré sur 8319)
$env:Path += ";C:\xampp\php;C:\xampp\mysql\bin"
$env:PYTHONIOENCODING = "utf-8"
$py = if (Get-Command py -ErrorAction SilentlyContinue) { "py" } else { "python" }
$tests = "flow dir banner archive sg mgmt mgmt2 mgmt3 mgmt4 bilan docs place profil hist security security_ui blocks public clublogo trombi landing evenement cssaudit responsive".Split(" ")
$fail = 0
foreach ($t in $tests) {
  # base fraîche avant chaque scénario
  cmd /c "mysql -uroot --default-character-set=utf8mb4 < api\sql\schema.sql" | Out-Null
  Remove-Item storage\mails.log -ErrorAction SilentlyContinue
  $out = & $py "api\tests\browser\$t.py" 2>&1
  if ($LASTEXITCODE -eq 0) { "[PASS] $t" }
  else { "[FAIL] $t"; $out | Select-Object -Last 15; $fail = 1 }
}
exit $fail