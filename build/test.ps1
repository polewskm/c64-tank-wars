#!/usr/bin/env pwsh
# Copyright © Marcin Polewski
# SPDX-License-Identifier: MIT

<#
.SYNOPSIS
Tests the build tools and the files ./build/build.ps1 wrote.

.DESCRIPTION
Runs Node's test runner over tools/*.test.mjs: the BASIC tokenizer and the disk writer, and the programs and disk in
artifacts/, which those tests check whenever the sources they come from exist. Then it type-checks, lints (Biome) and
tests (Vitest) the web version's page in web/ with pnpm. Run ./build/build.ps1 first.

.EXAMPLE
./build/test.ps1
#>
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$root = Split-Path -Parent $PSScriptRoot
$tests = @(Get-ChildItem -Path (Join-Path $root 'tools') -Filter '*.test.mjs' -File -ErrorAction SilentlyContinue)
if ($tests.Count -eq 0) {
    Write-Output 'Nothing to test yet: tools/ has no *.test.mjs files.'
    return
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    $useNode = Join-Path $root '.template/Use-Node.ps1'
    if (Test-Path -LiteralPath $useNode) {
        . $useNode
    }
}

Push-Location $root
try {
    node --test @($tests.FullName)
    if (-not (Test-Path -LiteralPath (Join-Path $root 'web/node_modules'))) {
        throw 'web/node_modules is missing: run ./build/build.ps1 first, which installs the page''s packages.'
    }
    pnpm --dir web typecheck
    pnpm --dir web lint
    pnpm --dir web test
} finally {
    Pop-Location
}
