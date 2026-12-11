$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$builder = Join-Path $PSScriptRoot "New-IISDRegistration.ps1"
$temporary = Join-Path ([System.IO.Path]::GetTempPath()) ("iisd-registration-test-" + [guid]::NewGuid().ToString("N"))

function Assert($Condition, [string] $Message) {
    if (-not $Condition) { throw $Message }
}

function Assert-Throws([scriptblock] $Action, [string] $Expected) {
    try { & $Action }
    catch {
        if ($_.Exception.Message -like "*$Expected*") { return }
        throw
    }
    throw "Expected error containing: $Expected"
}

New-Item -ItemType Directory -Path $temporary | Out-Null
try {
    $staffPath = Join-Path $root "IISD_Staff_Extensions"
    $studentPath = Join-Path $root "IISD_Student_Extensions"
    $staffOutput = Join-Path $temporary "staff"
    $studentOutput = Join-Path $temporary "student"
    & $builder -PluginPath $staffPath -OutputDirectory $staffOutput | Out-Null
    & $builder -PluginPath $studentPath -OutputDirectory $studentOutput -WarningAction SilentlyContinue | Out-Null
    $staffFile = Join-Path $staffOutput "registration_IISD_Staff_Extensions.json"
    $studentFile = Join-Path $studentOutput "registration_IISD_Student_Extensions.json"
    $staff = Get-Content -LiteralPath $staffFile -Raw | ConvertFrom-Json
    $student = Get-Content -LiteralPath $studentFile -Raw | ConvertFrom-Json
    Assert ($staff.version -eq 1 -and $staff.generatorVersion -eq "1.0.0") "Incorrect registration or generator version."
    Assert ($staff.fields.Count -eq 8) "Staff extension fields were not all generated."
    Assert ($student.fields.Count -eq 9) "Student schema-backed fields were not generated."
    $supervised = @($staff.fields | Where-Object { $_.field -eq "Supervised_By" })[0]
    Assert ($supervised.coreTable -eq "SchoolStaff" -and $supervised.dbTableName -eq "U_IISD_SchoolStaff" -and
        $supervised.alternateCoreTable -eq "Teachers") "Staff schema metadata was not preserved."
    Assert ($supervised.rows.'staff-new' -eq "iisdExtension_u_iisd_teachers_supervised_by" -and
        $supervised.rows.'staff-edit' -eq "iisdExtension_u_iisd_teachers_supervised_by") "Faculty rows were not associated with both pages."
    $graduation = @($student.fields | Where-Object { $_.field -eq "Graduation_Date" })[0]
    Assert ($graduation.rows.'student-demographics' -and $graduation.rows.'student-transfer') "Student pages were not merged."
    Assert (@($student.fields | Where-Object { $_.field -eq "Concussion_Awareness" }).Count -eq 0) "Incompatible row must not be registered."

    $original = [System.IO.File]::ReadAllText($staffFile)
    Assert-Throws { & $builder -PluginPath $staffPath -OutputDirectory $staffOutput } "already exists"
    Assert ([System.IO.File]::ReadAllText($staffFile) -ceq $original) "Existing registration was modified without Force."
    & $builder -PluginPath $staffPath -OutputDirectory $staffOutput -Force | Out-Null
    Assert ([System.IO.File]::ReadAllText($staffFile) -ceq $original) "Repeated generation must be deterministic."
    Assert-Throws { & $builder -PluginPath $staffPath -OutputDirectory $staffOutput -PluginName "../bad" } "PluginName"

    $vendorOutput = Join-Path $temporary "vendor"
    & $builder -PluginPath $staffPath -OutputDirectory $vendorOutput -PluginName "Vendor_Staff" | Out-Null
    $vendor = Get-Content -LiteralPath (Join-Path $vendorOutput "registration_Vendor_Staff.json") -Raw | ConvertFrom-Json
    Assert ($vendor.plugin -eq "Vendor_Staff" -and $vendor.fields[0].id.StartsWith("plugin.vendor_staff.")) "PluginName did not produce stable provider IDs."

    $fixture = Join-Path $temporary "fixture"
    Copy-Item -LiteralPath $staffPath -Destination $fixture -Recurse
    & $builder -PluginPath $fixture -PluginName "Vendor_Default" | Out-Null
    Assert (Test-Path -LiteralPath (Join-Path $fixture "web_root/admin/iisd_configuration/registrations/registration_Vendor_Default.json")) "Default output path is incorrect."
    $editFragment = Join-Path $fixture "web_root/admin/faculty/edit.iisd_staff_extensions.content.footer.txt"
    Remove-Item -LiteralPath $editFragment
    $badOutput = Join-Path $temporary "incomplete"
    Assert-Throws { & $builder -PluginPath $fixture -OutputDirectory $badOutput } "both the new and edit pages"
    Assert (-not (Test-Path -LiteralPath $badOutput)) "Incomplete faculty registration was written."

    Copy-Item -LiteralPath (Join-Path $staffPath "user_schema_root/U_IISD_Teachers.xml") `
        -Destination (Join-Path $fixture "user_schema_root/duplicate.xml")
    Assert-Throws { & $builder -PluginPath $fixture -OutputDirectory $badOutput } "Duplicate schema binding"
    Assert (-not (Test-Path -LiteralPath $badOutput)) "Duplicate schema registration was written."
    Assert-Throws { & $builder -PluginPath $fixture -OutputDirectory $staffOutput -Force } "Duplicate schema binding"
    Assert ([System.IO.File]::ReadAllText($staffFile) -ceq $original) "Invalid input overwrote an existing registration."
    Write-Output "Registration Builder checks passed."
}
finally {
    if (Test-Path -LiteralPath $temporary) {
        [System.IO.Directory]::Delete($temporary, $true)
    }
}
