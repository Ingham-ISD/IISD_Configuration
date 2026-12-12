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
    Assert ($staff.version -eq 1 -and $staff.generatorVersion -eq "3.0.0") "Incorrect registration or generator version."
    Assert ($staff.fields.Count -eq 8) "Staff extension fields were not all generated."
    Assert ($student.fields.Count -eq 18) "Student extension and native fields were not generated."
    Assert (@($student.fields | Where-Object { $_.source -eq "student" -and $_.field -eq "home_room" }).Count -eq 1) "Native student field was not generated."
    Assert (@($student.fields | Where-Object { $_.source -eq "student" -and $_.field -eq "Concussion_Awareness" }).Count -eq 1) "Student field with an extension binding was not generated."
    Assert (@($staff.codeSets | Where-Object { $_.field -eq "Department" -and $_.codeType -eq "IISD Faculty Dept" }).Count -eq 1) "Faculty extension CodeSet was not generated."
    $supervised = @($staff.fields | Where-Object { $_.field -eq "Supervised_By" })[0]
    Assert ($supervised.coreTable -eq "SchoolStaff" -and $supervised.dbTableName -eq "U_IISD_SchoolStaff" -and
        $supervised.alternateCoreTable -eq "Teachers") "Staff schema metadata was not preserved."
    Assert ($supervised.rows.'staff-new' -eq "iisdExtension_u_iisd_teachers_supervised_by" -and
        $supervised.rows.'staff-edit' -eq "iisdExtension_u_iisd_teachers_supervised_by") "Faculty rows were not associated with both pages."
    $graduation = @($student.fields | Where-Object { $_.field -eq "Graduation_Date" })[0]
    Assert ($graduation.rows.'student-demographics' -and $graduation.rows.'student-edittransfer1') "Student pages were not merged."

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

    $groupFixture = Join-Path $temporary "group-fixture"
    $groupSchema = Join-Path $groupFixture "user_schema_root"
    $groupStudents = Join-Path $groupFixture "web_root\admin\students"
    New-Item -ItemType Directory -Path $groupSchema, $groupStudents -Force | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $groupFixture "plugin.xml"), '<plugin name="Vendor" />')
    [System.IO.File]::WriteAllText((Join-Path $groupSchema "schema.xml"), @'
<psExtension><extensionname>U_Vendor</extensionname>
  <extendedTable coreTable="Students" dbTableName="U_Vendor">
    <field name="First" comment="First" /><field name="Second" comment="Second" />
  </extendedTable>
</psExtension>
'@)
    $groupFragment = Join-Path $groupStudents "generaldemographics.vendor.content.footer.txt"
    $groupMarkup = @'
<textarea id="vendor-options" hidden>~[x:codesetoptions;codetype=Choices;includeblank;value=~([Students.U_Vendor]First)]</textarea>
<datalist id="vendor-list" aria-label="Available choices"></datalist>
<datalist id="other-list"></datalist>
<datalist id="group-list" title="Second options"></datalist>
<table class="iisd-extension-templates">
  <tr id="vendor-group"><td>Choices</td><td>
    <div id="iisdExtension_u_vendor_first"><input name="[Students.U_Vendor]First"></div>
    <div id="iisdExtension_u_vendor_second"><label><input name="[Students.U_Vendor]Second" list="group-list">Second</label></div>
  </td></tr>
  <tr id="iisdStudent_nativefield"><td>Native Field</td><td><input name="[Students]NativeField" list="vendor-list"></td></tr>
  <tr id="iisdStudent_otherfield"><td>Other Field</td><td><input name="[Students]OtherField" list="other-list"></td></tr>
</table>
'@
    [System.IO.File]::WriteAllText($groupFragment, $groupMarkup)
    $groupOutput = Join-Path $temporary "group-output"
    $warnings = @()
    & $builder -PluginPath $groupFixture -OutputDirectory $groupOutput -WarningVariable warnings -WarningAction SilentlyContinue | Out-Null
    $groupFile = Join-Path $groupOutput "registration_Vendor.json"
    $generated = Get-Content -LiteralPath $groupFile -Raw | ConvertFrom-Json
    Assert ($generated.fields.Count -eq 4 -and $generated.columnGroups.Count -eq 1) "Provider fields and group were not generated."
    $first = @($generated.fields | Where-Object { $_.field -eq "First" })[0]
    Assert ($generated.columnGroups[0].members -contains $first.id -and
        $generated.columnGroups[0].members.Count -eq 2 -and
        $generated.columnGroups[0].containerId -eq "vendor-group") "Provider group members or container are incorrect."
    Assert (@($generated.codeSets | Where-Object { $_.field -eq "First" -and $_.codeType -eq "Choices" -and $_.optionsKind -eq "codeset" }).Count -eq 1) "Student CodeSet was not generated."
    Assert (@($generated.codeSets | Where-Object { $_.field -eq "NativeField" -and $_.listLabel -eq "Available choices" -and $_.optionsKind -eq "datalist" }).Count -eq 1) "Labeled datalist was not generated."
    Assert (@($generated.codeSets | Where-Object { $_.source -eq "extension" -and $_.field -eq "Second" -and $_.listLabel -eq "Second options" }).Count -eq 1) "Grouped extension datalist was not generated."
    Assert (@($warnings | Where-Object { "$_" -like "*listLabel*" }).Count -eq 1) "Ambiguous datalist was not reported."

    $oldId = $first.id
    $first.id = "vendor.existing.first"
    $first | Add-Member -NotePropertyName "manualNote" -NotePropertyValue "keep field metadata"
    $generated.columnGroups[0].id = "group-existing"
    $generated.columnGroups[0].label = "Custom group"
    $generated.columnGroups[0].members = @($generated.columnGroups[0].members | ForEach-Object {
        if ($_ -eq $oldId) { $first.id } else { $_ }
    })
    $generated.codeSets += [pscustomobject]@{
        page = "student-demographics"; key = "otherfield"; source = "student"; field = "OtherField"
        optionsId = "other-list"; optionsKind = "datalist"; listLabel = "Vendor list"
    }
    $generated | Add-Member -NotePropertyName "customMetadata" -NotePropertyValue "preserve me"
    $deepMetadata = "keep nested metadata"
    for ($i = 0; $i -lt 12; $i++) { $deepMetadata = @{ child = $deepMetadata } }
    $generated | Add-Member -NotePropertyName "deepMetadata" -NotePropertyValue $deepMetadata
    [System.IO.File]::WriteAllText($groupFile, ($generated | ConvertTo-Json -Depth 20), [System.Text.UTF8Encoding]::new($false))
    & $builder -PluginPath $groupFixture -OutputDirectory $groupOutput -Force -WarningAction SilentlyContinue | Out-Null
    $regenerated = Get-Content -LiteralPath $groupFile -Raw | ConvertFrom-Json
    Assert (@($regenerated.fields | Where-Object { $_.field -eq "First" -and $_.id -eq "vendor.existing.first" -and $_.manualNote -eq "keep field metadata" }).Count -eq 1) "Existing field ID or metadata was not preserved."
    Assert ($regenerated.columnGroups[0].id -eq "group-existing" -and $regenerated.columnGroups[0].label -eq "Custom group" -and
        $regenerated.columnGroups[0].members -contains "vendor.existing.first") "Existing group metadata was not preserved."
    Assert (@($regenerated.codeSets | Where-Object { $_.optionsId -eq "other-list" -and $_.listLabel -eq "Vendor list" }).Count -eq 1 -and
        $regenerated.customMetadata -eq "preserve me") "Manual metadata was not preserved."
    $deepMetadata = $regenerated.deepMetadata
    for ($i = 0; $i -lt 12; $i++) { $deepMetadata = $deepMetadata.child }
    Assert ($deepMetadata -ceq "keep nested metadata") "Deep existing metadata was not preserved."
    $preserved = [System.IO.File]::ReadAllText($groupFile)
    [System.IO.File]::WriteAllText($groupFragment, $groupMarkup.Replace('<tr id="vendor-group">', '<tr>'))
    Assert-Throws { & $builder -PluginPath $groupFixture -OutputDirectory $groupOutput -Force } "exactly two cells"
    Assert ([System.IO.File]::ReadAllText($groupFile) -ceq $preserved) "Invalid provider group overwrote the registration."
    [System.IO.File]::WriteAllText($groupFragment, $groupMarkup.Replace('class="iisd-extension-templates"', 'class="other"'))
    Assert-Throws { & $builder -PluginPath $groupFixture -OutputDirectory $groupOutput -Force } "iisd-extension-templates"
    Assert ([System.IO.File]::ReadAllText($groupFile) -ceq $preserved) "Unmanaged provider group overwrote the registration."
    [System.IO.File]::WriteAllText($groupFragment, $groupMarkup)
    $invalid = $preserved | ConvertFrom-Json
    $invalid.codeSets += $invalid.codeSets[0]
    [System.IO.File]::WriteAllText($groupFile, ($invalid | ConvertTo-Json -Depth 20), [System.Text.UTF8Encoding]::new($false))
    $invalidContent = [System.IO.File]::ReadAllText($groupFile)
    Assert-Throws { & $builder -PluginPath $groupFixture -OutputDirectory $groupOutput -Force } "Duplicate CodeSet metadata"
    Assert ([System.IO.File]::ReadAllText($groupFile) -ceq $invalidContent) "Invalid existing metadata was overwritten."

    $nativeFixture = Join-Path $temporary "native-fixture"
    $nativeStudents = Join-Path $nativeFixture "web_root\admin\students"
    New-Item -ItemType Directory -Path $nativeStudents -Force | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $nativeFixture "plugin.xml"), '<plugin name="Native" />')
    [System.IO.File]::WriteAllText((Join-Path $nativeStudents "generaldemographics.native.content.footer.txt"),
        '<table class="iisd-extension-templates"><tr id="iisdStudent_nativefield"><td>Native Field</td><td><input name="[Students]NativeField"></td></tr></table>')
    $nativeOutput = Join-Path $temporary "native-output"
    & $builder -PluginPath $nativeFixture -OutputDirectory $nativeOutput | Out-Null
    $native = Get-Content -Raw -LiteralPath (Join-Path $nativeOutput "registration_Native.json") | ConvertFrom-Json
    Assert ($native.fields.Count -eq 1 -and $native.fields[0].source -eq "student") "Student-only plugin must not require a schema."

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
