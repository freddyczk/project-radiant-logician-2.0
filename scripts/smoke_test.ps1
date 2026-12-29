<#
.SYNOPSIS
    Runs API smoke tests against the Tama-Neko 2.0 backend.
.DESCRIPTION
    Verifies GET /health, GET /catalog/appearances (888 combos), and that
    GET /pets rejects unauthenticated requests with HTTP 401.
#>

param(
    [string]$BaseUrl = "http://127.0.0.1:8000"
)

$BaseUrl = $BaseUrl.TrimEnd("/")
$Passed = 0
$Failed = 0

function Record-Result {
    param(
        [bool]$Success,
        [string]$CheckName,
        [string]$Detail
    )

    if ($Success) {
        $script:Passed++
        Write-Host "[PASS] $CheckName - $Detail" -ForegroundColor Green
    } else {
        $script:Failed++
        Write-Host "[FAIL] $CheckName - $Detail" -ForegroundColor Red
    }
}

Write-Host "=== Tama-Neko 2.0 API Smoke Test ($BaseUrl) ===" -ForegroundColor Cyan

# Check 1: GET /health returns status == "ok"
try {
    $health = Invoke-RestMethod -Uri "$BaseUrl/health" -Method Get -TimeoutSec 5
    if ($null -ne $health -and $health.status -eq "ok") {
        Record-Result -Success $true -CheckName "GET /health" -Detail "status = ok"
    } else {
        Record-Result -Success $false -CheckName "GET /health" -Detail "Unexpected payload: $($health | ConvertTo-Json -Compress)"
    }
} catch {
    Record-Result -Success $false -CheckName "GET /health" -Detail $_.Exception.Message
}

# Check 2: GET /catalog/appearances returns total_combinations == 888
try {
    $catalog = Invoke-RestMethod -Uri "$BaseUrl/catalog/appearances" -Method Get -TimeoutSec 5
    if ($null -ne $catalog -and $catalog.total_combinations -eq 888) {
        Record-Result -Success $true -CheckName "GET /catalog/appearances" -Detail "total_combinations = 888"
    } else {
        Record-Result -Success $false -CheckName "GET /catalog/appearances" -Detail "Expected total_combinations = 888, got '$($catalog.total_combinations)'"
    }
} catch {
    Record-Result -Success $false -CheckName "GET /catalog/appearances" -Detail $_.Exception.Message
}

# Check 3: GET /pets without Authorization token returns HTTP 401
try {
    $null = Invoke-RestMethod -Uri "$BaseUrl/pets" -Method Get -TimeoutSec 5
    Record-Result -Success $false -CheckName "GET /pets (no token)" -Detail "Expected HTTP 401, but request succeeded"
} catch {
    $statusCode = $null
    if ($_.Exception.Response) {
        try {
            $statusCode = [int]$_.Exception.Response.StatusCode
        } catch {
            $statusCode = $null
        }
    }

    if ($statusCode -eq 401) {
        Record-Result -Success $true -CheckName "GET /pets (no token)" -Detail "Returned HTTP 401 Unauthorized"
    } elseif ($null -ne $statusCode) {
        Record-Result -Success $false -CheckName "GET /pets (no token)" -Detail "Expected HTTP 401, got HTTP $statusCode"
    } else {
        Record-Result -Success $false -CheckName "GET /pets (no token)" -Detail $_.Exception.Message
    }
}

Write-Host ""
$Total = $Passed + $Failed
if ($Failed -eq 0) {
    Write-Host "SUMMARY: PASS ($Passed/$Total checks passed)" -ForegroundColor Green
    exit 0
} else {
    Write-Host "SUMMARY: FAIL ($Passed/$Total passed, $Failed failed)" -ForegroundColor Red
    exit 1
}
