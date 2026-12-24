$paths = Get-Content .\baseline-paths.txt
$stage = New-Object System.Collections.Generic.List[string]
$exclude = New-Object System.Collections.Generic.List[string]

function Is-GeneratedOrLocal($p){
  if($p -match '(^|/)build-.*\.txt$'){return $true}
  if($p -match '(^|/)test-.*\.txt$'){return $true}
  if($p -match '(^|/)typecheck-.*\.txt$'){return $true}
  if($p -match '(^|/)vitest.*\.txt$'){return $true}
  if($p -match '(^|/).*-output.*\.txt$'){return $true}
  if($p -match '(^|/)schemas-fail.*\.txt$'){return $true}
  if($p -match '(^|/)(customer-test\.txt|install-electron-vite\.txt|graphify-update\.txt)$'){return $true}
  if($p -match '(^|/)npm-ls.*\.txt$'){return $true}
  if($p -match '(^|/)(final-.*\.txt|baseline-.*\.txt)$'){return $true}
  if($p -match '(^|/)debug_.*'){return $true}
  if($p -match '(^|/)run_.*\.ps1$'){return $true}
  if($p -match '(^|/)\.gitignore\.backup$|(^|/)\.claude/settings\.json\.graphify-bak$'){return $true}
  if($p -match '(^|/)\.vyapara-test-identity/'){return $true}
  if($p -match '^\.opencode/|^\.continue/'){return $true}
  if($p -match '^apps/desktop/out/'){return $true}
  if($p -match '^apps/desktop/electron/main/services/scratch/'){return $true}
  if($p -match '^apps/desktop/electron/main/services/temp_output\.txt$'){return $true}
  if($p -match '^graphify-out/(cache/|.*\.pending\.json$|.*\.sig$|\.cloud-cta-shown$|\.graphify_build_state\.json$|\.graphify_root$|\.graphify_build\.json$|\.graphify_analysis\.json$|\.graphify_labels\.json$)'){return $true}
  return $false
}

$curatedGraph = @('graphify-out/graph.json','graphify-out/graph.html','graphify-out/GRAPH_REPORT.md','graphify-out/manifest.json')

foreach($p in $paths){
  $p = $p.Trim(); if(!$p){continue}
  if(Is-GeneratedOrLocal $p){ $exclude.Add("$p`t[EXCLUDE generated/local/scratch/cache/state]"); continue }
  if($p -like 'graphify-out/2026-*'){ $exclude.Add("$p`t[EXCLUDE graphify dated snapshot/history; curated current artifacts preferred]"); continue }
  if($p -like 'graphify-out/*'){
    if($curatedGraph -contains $p){ $stage.Add($p) } else { $exclude.Add("$p`t[EXCLUDE non-curated graphify runtime/state]") }
    continue
  }
  if($p -match '^(package\.json|tsconfig\.json|vitest\.config\.ts|AGENTS\.md|CLAUDE\.md)$'){ $stage.Add($p); continue }
  if($p -eq 'FINAL_ACCEPTANCE_REPORT.md'){ $exclude.Add("$p`t[EXCLUDE closure report artifact; not required for reproducible build/runtime]"); continue }
  if($p -match '^packages/'){ $stage.Add($p); continue }
  if($p -match '^apps/desktop/'){ $stage.Add($p); continue }
  if($p -match '^apps/web/'){ $stage.Add($p); continue }
  if($p -match '^docs/architecture/'){ $stage.Add($p); continue }
  if($p -match '^\.claude/'){ $exclude.Add("$p`t[EXCLUDE local/tool-specific Claude config/skills unless standardized]"); continue }
  $exclude.Add("$p`t[EXCLUDE unclassified/local]")
}

$stage = $stage | Sort-Object -Unique
$exclude = $exclude | Sort-Object -Unique
$stage | Set-Content -Encoding utf8 .\stage-manifest.txt
$exclude | Set-Content -Encoding utf8 .\exclude-manifest.txt
"STAGE_COUNT=$($stage.Count)"
"EXCLUDE_COUNT=$($exclude.Count)"
