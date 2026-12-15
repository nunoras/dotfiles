if (Get-Command oh-my-posh -ErrorAction SilentlyContinue) {
    $theme = Join-Path $PSScriptRoot 'theme.omp.json'
    if (Test-Path $theme) {
        oh-my-posh init pwsh --config $theme | Invoke-Expression
    } else {
        oh-my-posh init pwsh | Invoke-Expression
    }
}

if (Get-Command zoxide -ErrorAction SilentlyContinue) {
    Invoke-Expression (& { (zoxide init powershell | Out-String) })
}

$psrl = Get-Module -ListAvailable -Name PSReadLine | Sort-Object Version -Descending | Select-Object -First 1
if ($psrl) {
    Import-Module PSReadLine
    try {
        if ($psrl.Version -ge [version]'2.2.0') {
            Set-PSReadLineOption -PredictionSource HistoryAndPlugin -PredictionViewStyle ListView
        } elseif ($psrl.Version -ge [version]'2.1.0') {
            Set-PSReadLineOption -PredictionSource History
        }
    } catch {}
    Set-PSReadLineKeyHandler -Key Tab -Function MenuComplete
}

if ((Get-Module -ListAvailable -Name PSFzf) -and (Get-Command fzf -ErrorAction SilentlyContinue)) {
    Import-Module PSFzf
    Set-PsFzfOption -PSReadlineChordProvider 'Ctrl+t' -PSReadlineChordReverseHistory 'Ctrl+r'
}

if (Get-Module -ListAvailable -Name Terminal-Icons) {
    Import-Module Terminal-Icons
}

