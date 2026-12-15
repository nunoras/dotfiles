#Requires -Version 5.1
[CmdletBinding()]
param(
    [switch]$WhatIfLinks
)

$ErrorActionPreference = 'Stop'
$RepoRoot = $PSScriptRoot
$PrivateRoot = if ($env:DOTFILES_PRIVATE) { $env:DOTFILES_PRIVATE } else { Join-Path (Split-Path $RepoRoot -Parent) 'dotfiles-private' }

function Invoke-PauseIfStandalone {
    if (-not $env:WT_SESSION) {
        Write-Host "`nPress any key to close..." -NoNewline -ForegroundColor DarkGray
        try { [Console]::ReadKey($true) | Out-Null } catch {}
    }
}
trap { Write-Host "ERROR: $_" -ForegroundColor Red; Invoke-PauseIfStandalone; break }

function New-RepoSymlink {
    param(
        [Parameter(Mandatory)] [string]$LinkPath,
        [Parameter(Mandatory)] [string]$TargetPath
    )

    if (-not (Test-Path $TargetPath)) {
        Write-Host "  skip   (no source) $TargetPath" -ForegroundColor DarkGray
        return
    }

    $parent = Split-Path $LinkPath -Parent
    if ($parent -and -not (Test-Path $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }

    $existing = Get-Item -LiteralPath $LinkPath -Force -ErrorAction SilentlyContinue

    if ($existing -and $existing.LinkType -eq 'SymbolicLink') {
        $resolvedTarget = (Resolve-Path $TargetPath).Path
        $resolvedLink   = (Resolve-Path $existing.Target -ErrorAction SilentlyContinue).Path
        if ($resolvedLink -eq $resolvedTarget) {
            Write-Host "  ok     $LinkPath" -ForegroundColor DarkGreen
            return
        }
    }

    if ($WhatIfLinks) {
        Write-Host "  WOULD  $LinkPath -> $TargetPath" -ForegroundColor Yellow
        return
    }

    if ($existing) {
        $backup = "$LinkPath.bak-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
        Move-Item -LiteralPath $LinkPath -Destination $backup -Force
        Write-Host "  backup $LinkPath -> $backup" -ForegroundColor Yellow
    }

    New-Item -ItemType SymbolicLink -Path $LinkPath -Target $TargetPath | Out-Null
    Write-Host "  link   $LinkPath -> $TargetPath" -ForegroundColor Green
}

function Remove-DanglingRepoLinks {
    param([Parameter(Mandatory)] [string[]]$Directories)

    $repoPrefix = (Resolve-Path $RepoRoot).Path.TrimEnd('\') + '\'
    foreach ($dir in $Directories) {
        if (-not (Test-Path -LiteralPath $dir)) { continue }
        foreach ($item in Get-ChildItem -LiteralPath $dir -Force -ErrorAction SilentlyContinue) {
            if (-not $item.LinkType) { continue }
            $target = @($item.Target)[0]
            if (-not $target -or -not $target.StartsWith($repoPrefix, [StringComparison]::OrdinalIgnoreCase)) { continue }
            if (Test-Path -LiteralPath $target) { continue }
            if ($WhatIfLinks) {
                Write-Host "  WOULD  remove dangling $($item.FullName)" -ForegroundColor Yellow
                continue
            }
            if ($item.PSIsContainer) { [System.IO.Directory]::Delete($item.FullName, $false) } else { $item.Delete() }
            Write-Host "  remove dangling $($item.FullName) -> $target" -ForegroundColor Yellow
        }
    }
}

function Add-PrivateSkillLinks {
    $skillsRoot = Join-Path $PrivateRoot 'skills'
    if (-not (Test-Path -LiteralPath $skillsRoot)) {
        Write-Host "  skip   private skills (no $skillsRoot)" -ForegroundColor DarkGray
        return
    }
    Write-Host "dotfiles: linking private skills from $PrivateRoot" -ForegroundColor Cyan
    $exclude = Join-Path $RepoRoot '.git\info\exclude'
    foreach ($skill in Get-ChildItem -LiteralPath $skillsRoot -Directory) {
        New-RepoSymlink "$RepoRoot\ai\skills\$($skill.Name)" $skill.FullName
        if ($WhatIfLinks) { continue }
        $entry = "ai/skills/$($skill.Name)"
        $listed = if (Test-Path -LiteralPath $exclude) { @(Get-Content -LiteralPath $exclude) } else { @() }
        if ($listed -notcontains $entry) { Add-Content -LiteralPath $exclude -Value $entry }
    }
}

function Sync-SharedSkills {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Write-Host "  skip   shared skills (node not found)" -ForegroundColor Yellow
        return
    }
    Write-Host "dotfiles: linking skills into ~/.agents/skills for pi and Codex" -ForegroundColor Cyan
    $syncArgs = @("$RepoRoot\ai\scripts\skills-sync.mjs")
    if ($WhatIfLinks) { $syncArgs += '--dry-run' }
    & node @syncArgs | Select-Object -Last 1 | ForEach-Object { Write-Host "  $_" -ForegroundColor Green }
}

function Set-TerminalAppearance {
    param(
        [Parameter(Mandatory)] [string]$AppearanceFile,
        [string]$SchemesFile,
        [string]$KeybindingsFile
    )

    if (-not (Test-Path $AppearanceFile)) { return }

    $candidates = @(
        "$env:LOCALAPPDATA\Packages\Microsoft.WindowsTerminal_8wekyb3d8bbwe\LocalState\settings.json",
        "$env:LOCALAPPDATA\Packages\Microsoft.WindowsTerminalPreview_8wekyb3d8bbwe\LocalState\settings.json",
        "$env:LOCALAPPDATA\Microsoft\Windows Terminal\settings.json"
    )
    $settingsPath = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $settingsPath) {
        Write-Host "  skip   (Windows Terminal not found)" -ForegroundColor DarkGray
        return
    }

    $appearance = Get-Content $AppearanceFile -Raw | ConvertFrom-Json
    $settings   = Get-Content $settingsPath  -Raw | ConvertFrom-Json

    if (-not $settings.profiles) {
        $settings | Add-Member -NotePropertyName profiles -NotePropertyValue ([pscustomobject]@{}) -Force
    }
    if (-not $settings.profiles.defaults) {
        $settings.profiles | Add-Member -NotePropertyName defaults -NotePropertyValue ([pscustomobject]@{}) -Force
    }
    foreach ($prop in $appearance.PSObject.Properties) {
        $settings.profiles.defaults | Add-Member -NotePropertyName $prop.Name -NotePropertyValue $prop.Value -Force
    }

    if ($SchemesFile -and (Test-Path $SchemesFile)) {
        $ourSchemes = @(Get-Content $SchemesFile -Raw | ConvertFrom-Json)
        $merged = @($settings.schemes | Where-Object { $_ })
        foreach ($sc in $ourSchemes) {
            $merged = @($merged | Where-Object { $_.name -ne $sc.name })
            $merged += $sc
        }
        $settings | Add-Member -NotePropertyName schemes -NotePropertyValue $merged -Force
    }

    if ($KeybindingsFile -and (Test-Path $KeybindingsFile)) {
        $ourBinds = @(Get-Content $KeybindingsFile -Raw | ConvertFrom-Json)
        $merged = @($settings.keybindings | Where-Object { $_ })
        foreach ($kb in $ourBinds) {
            $merged = @($merged | Where-Object { $_.keys -ne $kb.keys })
            $merged += $kb
        }
        $settings | Add-Member -NotePropertyName keybindings -NotePropertyValue $merged -Force
    }

    if ($WhatIfLinks) {
        Write-Host "  WOULD  apply Windows Terminal appearance + schemes -> $settingsPath" -ForegroundColor Yellow
        return
    }

    $settings | ConvertTo-Json -Depth 32 | Set-Content -Path $settingsPath -Encoding UTF8
    Write-Host "  apply  Windows Terminal appearance + schemes -> defaults" -ForegroundColor Green
}

$DevModeKey  = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock'
$DevModeName = 'AllowDevelopmentWithoutDevLicense'

function Test-CanSymlink {
    $src  = Join-Path $env:TEMP "dotfiles_probe_$PID.src"
    $link = Join-Path $env:TEMP "dotfiles_probe_$PID.lnk"
    Set-Content -Path $src -Value '' -Force
    Remove-Item $link -Force -ErrorAction SilentlyContinue
    $ok = $false
    try { New-Item -ItemType SymbolicLink -Path $link -Target $src -ErrorAction Stop | Out-Null; $ok = $true } catch {}
    Remove-Item $link, $src -Force -ErrorAction SilentlyContinue
    return $ok
}

function Test-DeveloperMode {
    (Get-ItemProperty -Path $DevModeKey -Name $DevModeName -ErrorAction SilentlyContinue).$DevModeName -eq 1
}

function Enable-DeveloperMode {
    if (Test-DeveloperMode) {
        Write-Host "  ok     Developer Mode already on" -ForegroundColor DarkGreen
        return
    }

    $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    if ($isAdmin) {
        New-Item -Path $DevModeKey -Force | Out-Null
        Set-ItemProperty -Path $DevModeKey -Name $DevModeName -Value 1 -Type DWord -Force
        Write-Host "  set    Developer Mode = On" -ForegroundColor Green
        return
    }

    Write-Host "  Developer Mode is off; requesting elevation to enable it (accept the UAC prompt)..." -ForegroundColor Yellow
    $elevatedCmd = "New-Item -Path '$DevModeKey' -Force | Out-Null; " +
                   "Set-ItemProperty -Path '$DevModeKey' -Name '$DevModeName' -Value 1 -Type DWord -Force"
    try {
        $psExe = (Get-Process -Id $PID).Path
        Start-Process -FilePath $psExe -Verb RunAs -Wait `
            -ArgumentList '-NoProfile','-Command',$elevatedCmd
    } catch {
        Write-Host "  skip   couldn't elevate ($($_.Exception.Message))" -ForegroundColor Yellow
    }
}

Write-Host "dotfiles: applying machine preferences" -ForegroundColor Cyan

if ([Environment]::GetEnvironmentVariable('POWERSHELL_UPDATECHECK','User') -ne 'Off') {
    [Environment]::SetEnvironmentVariable('POWERSHELL_UPDATECHECK','Off','User')
    Write-Host "  set    POWERSHELL_UPDATECHECK=Off (user env)" -ForegroundColor Green
}

$personalize = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize'
if ((Get-ItemProperty -Path $personalize -Name EnableTransparency -ErrorAction SilentlyContinue).EnableTransparency -ne 1) {
    Set-ItemProperty -Path $personalize -Name EnableTransparency -Value 1
    Write-Host "  set    Windows transparency effects = On" -ForegroundColor Green
}

Set-TerminalAppearance "$RepoRoot\terminal\appearance.json" `
                       "$RepoRoot\terminal\schemes.json" `
                       "$RepoRoot\terminal\keybindings.json"

$fontInstalled = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts' -ErrorAction SilentlyContinue).PSObject.Properties.Name +
                 (Get-ItemProperty 'HKCU:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\Fonts' -ErrorAction SilentlyContinue).PSObject.Properties.Name |
                 Where-Object { $_ -like '*CaskaydiaCove*' -or $_ -like '*Caskaydia Cove*' }
if ($fontInstalled) {
    Write-Host "  ok     CaskaydiaCove Nerd Font already installed" -ForegroundColor DarkGreen
} elseif (Get-Command oh-my-posh -ErrorAction SilentlyContinue) {
    Write-Host "  install CaskaydiaCove Nerd Font via oh-my-posh..." -ForegroundColor Cyan
    oh-my-posh font install CascadiaCode
    Write-Host "  done   CaskaydiaCove Nerd Font" -ForegroundColor Green
} else {
    Write-Host "  skip   CaskaydiaCove Nerd Font (oh-my-posh not found; install manually from nerdfonts.com)" -ForegroundColor Yellow
}

if (-not $WhatIfLinks) {
    Write-Host "dotfiles: checking symlink capability" -ForegroundColor Cyan
    if (-not (Test-CanSymlink)) { Enable-DeveloperMode }

    if (-not (Test-CanSymlink)) {
        Write-Host ""
        if (Test-DeveloperMode) {
            Write-Host "Developer Mode is on now, but this shell started before that took effect." -ForegroundColor Yellow
            Write-Host "Open a new PowerShell and re-run install.ps1 to link configs." -ForegroundColor Yellow
        } else {
            Write-Host "Machine preferences applied. Skipping symlinks - can't create them yet." -ForegroundColor Yellow
            Write-Host "Do ONE of these, then re-run install.ps1 to link configs:" -ForegroundColor Yellow
            Write-Host "  1) Enable Developer Mode (one-time, no admin needed afterwards):" -ForegroundColor Yellow
            Write-Host "       Settings > Privacy & security > For developers > Developer Mode = On" -ForegroundColor Gray
            Write-Host "  2) Or run this script from an elevated 'Run as administrator' PowerShell." -ForegroundColor Yellow
        }
        Write-Host ""
        Invoke-PauseIfStandalone
        return
    }
}

Write-Host "dotfiles: linking configs from $RepoRoot" -ForegroundColor Cyan

New-RepoSymlink "$HOME\.claude\CLAUDE.md"     "$RepoRoot\ai\AGENTS.md"
New-RepoSymlink "$HOME\.claude\skills"        "$RepoRoot\ai\skills"
New-RepoSymlink "$HOME\.claude\agents"        "$RepoRoot\ai\agents"
New-RepoSymlink "$HOME\.claude\scripts"       "$RepoRoot\ai\scripts"
New-RepoSymlink "$HOME\.claude\settings.json" "$RepoRoot\claude\settings.json"

New-RepoSymlink "$HOME\.claude\statusline.mjs" "$RepoRoot\claude\statusline.mjs"
New-RepoSymlink "$HOME\.claude\pstack-models.md" "$RepoRoot\claude\pstack-models.md"

New-RepoSymlink "$HOME\Documents\PowerShell\Microsoft.PowerShell_profile.ps1" `
                "$RepoRoot\shell\Microsoft.PowerShell_profile.ps1"
New-RepoSymlink "$HOME\Documents\PowerShell\theme.omp.json" `
                "$RepoRoot\shell\theme.omp.json"

New-RepoSymlink "$HOME\.codex\AGENTS.md"      "$RepoRoot\ai\AGENTS.md"

New-RepoSymlink "$HOME\.pi\agent\AGENTS.md"    "$RepoRoot\ai\AGENTS.md"
New-RepoSymlink "$HOME\.pi\agent\settings.json" "$RepoRoot\pi\settings.json"
New-RepoSymlink "$HOME\.pi\agent\extensions"    "$RepoRoot\pi\extensions"
New-RepoSymlink "$HOME\.pi\agent\skills"        "$RepoRoot\pi\skills"

Remove-DanglingRepoLinks @(
    "$HOME\.claude",
    "$HOME\.claude\hooks",
    "$HOME\.codex",
    "$HOME\.pi\agent",
    "$HOME\Documents\PowerShell",
    "$env:APPDATA\Zed"
)

Add-PrivateSkillLinks
Sync-SharedSkills

Write-Host "done." -ForegroundColor Cyan
Invoke-PauseIfStandalone
