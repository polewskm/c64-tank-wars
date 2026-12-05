#!/usr/bin/env pwsh
# Copyright © Marcin Polewski
# SPDX-License-Identifier: MIT

<#
.SYNOPSIS
Builds the C64 programs and their disk image into artifacts/.

.DESCRIPTION
Assembles src/asm/tankwars.asm with 64tass into artifacts/tankwars.prg, tokenizes the BASIC V2 listing
src/basic/tankwars.bas into artifacts/tankwars-basic.prg with tools/basic-tokenize.mjs, and writes both to
artifacts/tankwars.d64 with tools/d64-write.mjs (ADR-1001). A source that doesn't exist yet is skipped.

64tass is found on PATH, or at the path in the TASS64 environment variable. Node.js is found on PATH, or through
.template/Use-Node.ps1 where the project has it.

.EXAMPLE
./build/build.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$root = Split-Path -Parent $PSScriptRoot
$artifacts = Join-Path $root 'artifacts'
$asm = Join-Path $root 'src/asm/tankwars.asm'
$basic = Join-Path $root 'src/basic/tankwars.bas'

if (-not (Test-Path -LiteralPath $asm) -and -not (Test-Path -LiteralPath $basic)) {
    Write-Output 'Nothing to build yet: neither src/asm/tankwars.asm nor src/basic/tankwars.bas exists.'
    return
}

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

New-Item -ItemType Directory -Force -Path $artifacts | Out-Null
Find-Node
$disk = @()

if (Test-Path -LiteralPath $asm) {
    $tass = Find-64tass
    $prg = Join-Path $artifacts 'tankwars.prg'
    & $tass --quiet --case-sensitive --ascii -Wall `
        --output $prg `
        --list (Join-Path $artifacts 'tankwars.lst') `
        --labels (Join-Path $artifacts 'tankwars.lbl') `
        $asm
    Write-Output "$prg`: $((Get-Item -LiteralPath $prg).Length) bytes"
    $disk += "TANK WARS=$prg"
}

if (Test-Path -LiteralPath $basic) {
    $prg = Join-Path $artifacts 'tankwars-basic.prg'
    node (Join-Path $root 'tools/basic-tokenize.mjs') $basic $prg
    $disk += "TANK WARS BASIC=$prg"
}

node (Join-Path $root 'tools/d64-write.mjs') (Join-Path $artifacts 'tankwars.d64') 'C64 TANK WARS' 'TW' @disk
