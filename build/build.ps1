#!/usr/bin/env pwsh
# Copyright © Marcin Polewski
# SPDX-License-Identifier: MIT

<#
.SYNOPSIS
Builds every iteration's C64 programs and disk image into artifacts/.

.DESCRIPTION
Each version folder under src/, such as src/v1 (ADR-1005), builds into its own folder under artifacts/:
64tass assembles asm/tankwars.asm into artifacts/<folder>/tankwars.prg, tools/basic-tokenize.mjs tokenizes the
BASIC V2 listing basic/tankwars.bas into artifacts/<folder>/tankwars-basic.prg, and tools/d64-write.mjs writes both to
artifacts/<folder>/tankwars.d64 (ADR-1001). A folder's menu/menu.bas, the BASIC V2 menu its disk starts with, is
tokenized into artifacts/<folder>/menu.prg and written first on the disk, named MENU, so LOAD"*",8 loads it
(ADR-1010). A source a folder doesn't have is skipped.

Then pnpm installs the web version's packages from web/pnpm-lock.yaml and builds its page into artifacts/web/,
and tools/site-build.mjs writes the site into artifacts/site/: each folder built at <folder>/ with its page,
programs and disk, the newest folder's page at the root, and once the page's assets, the emulator from
vendor/vc64web/, the Open ROMs from vendor/open-roms/, the Tank Wars ROMs from artifacts/roms/ with roms/NOTICE.md
and NCode Brand's notices from vendor/brand/ (ADR-1007 to ADR-1009, ADR-1011, ADR-1012). node tools/serve.mjs serves it.

The ROMs in roms/ are built into artifacts/roms/ by tools/roms-build.mjs: 64tass assembles BASIC and the KERNAL, and
the character set and the 1541's DOS follow, each checked against what vc64web takes as a ROM.

64tass is found on PATH, or at the path in the TASS64 environment variable. Node.js is found on PATH, or through
.template/Use-Node.ps1 where the project has it. pnpm is found on PATH.

.PARAMETER Iteration
Builds only this version folder, such as v1.

.EXAMPLE
./build/build.ps1

.EXAMPLE
./build/build.ps1 -Iteration v1
#>
[CmdletBinding()]
param(
    [string]$Iteration
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$root = Split-Path -Parent $PSScriptRoot
$artifacts = Join-Path $root 'artifacts'

function Find-Node {
    if (Get-Command node -ErrorAction SilentlyContinue) {
        return
    }
    $useNode = Join-Path $root '.template/Use-Node.ps1'
    if (Test-Path -LiteralPath $useNode) {
        . $useNode
    }
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw 'Node.js is needed: install the version in .node-version, or put node on PATH.'
    }
}

function Find-64tass {
    if ($env:TASS64) {
        if (-not (Test-Path -LiteralPath $env:TASS64)) {
            throw "TASS64 names $env:TASS64, which doesn't exist."
        }
        return $env:TASS64
    }
    $command = Get-Command 64tass -ErrorAction SilentlyContinue
    if (-not $command) {
        throw '64tass is needed: apt install 64tass, brew install 64tass, or the binaries at https://sourceforge.net/projects/tass64/files/binaries/ (then put it on PATH or set TASS64).'
    }
    return $command.Source
}

function Find-Pnpm {
    if (-not (Get-Command pnpm -ErrorAction SilentlyContinue)) {
        throw ('pnpm is needed for the web version: npm install -g pnpm@<the version packageManager names in ' +
            'web/package.json>, as CONTRIBUTING.md says.')
    }
}

Find-Node
node (Join-Path $root 'tools/roms-build.mjs')
$folders = @(node (Join-Path $root 'tools/iterations.mjs') | ConvertFrom-Json)
if ($Iteration) {
    if ($folders -notcontains $Iteration) {
        throw "src/$Iteration doesn't exist; the folders are: $($folders -join ', ')."
    }
    $folders = @($Iteration)
}
if ($folders.Count -eq 0) {
    Write-Output 'Nothing to build yet: src/ has no version folders.'
    return
}

foreach ($folder in $folders) {
    $source = Join-Path $root "src/$folder"
    $out = Join-Path $artifacts $folder
    $asm = Join-Path $source 'asm/tankwars.asm'
    $basic = Join-Path $source 'basic/tankwars.bas'
    New-Item -ItemType Directory -Force -Path $out | Out-Null
    $disk = @()

    if (Test-Path -LiteralPath $asm) {
        $prg = Join-Path $out 'tankwars.prg'
        & (Find-64tass) --quiet --case-sensitive --ascii -Wall `
            --output $prg `
            --list (Join-Path $out 'tankwars.lst') `
            --labels (Join-Path $out 'tankwars.lbl') `
            $asm
        Write-Output "$prg`: $((Get-Item -LiteralPath $prg).Length) bytes"
        $disk += "TANK WARS=$prg"
    }

    if (Test-Path -LiteralPath $basic) {
        $prg = Join-Path $out 'tankwars-basic.prg'
        node (Join-Path $root 'tools/basic-tokenize.mjs') $basic $prg
        $disk += "TANK WARS BASIC=$prg"
    }

    if ($disk.Count -eq 0) {
        throw "src/$folder has neither asm/tankwars.asm nor basic/tankwars.bas."
    }

    $menu = Join-Path $source 'menu/menu.bas'
    if (Test-Path -LiteralPath $menu) {
        $prg = Join-Path $out 'menu.prg'
        node (Join-Path $root 'tools/basic-tokenize.mjs') $menu $prg
        $disk = @("MENU=$prg") + $disk
    }

    node (Join-Path $root 'tools/d64-write.mjs') (Join-Path $out 'tankwars.d64') "TANK WARS $folder" 'TW' @disk
}

Find-Pnpm
$web = Join-Path $root 'web'
pnpm --dir $web install --frozen-lockfile
pnpm --dir $web build
node (Join-Path $root 'tools/site-build.mjs') @folders
