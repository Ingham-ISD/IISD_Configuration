[CmdletBinding()]
param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string] $PluginPath,

    [string] $PluginName,

    [string] $OutputDirectory,

    [switch] $Force
)

$ErrorActionPreference = "Stop"

# Increment this version whenever generation behavior or output changes.
$generatorVersion = "1.0.0"
$registrationVersion = 1
$identifierPattern = '^[A-Za-z][A-Za-z0-9_]{0,63}$'

function Read-SafeXml([string] $Path) {
    $settings = [System.Xml.XmlReaderSettings]::new()
    $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
    $settings.XmlResolver = $null
    $reader = [System.Xml.XmlReader]::Create($Path, $settings)
    try {
        $document = [System.Xml.XmlDocument]::new()
        $document.XmlResolver = $null
        $document.Load($reader)
        return $document
    }
    finally {
        $reader.Dispose()
    }
}

function Get-AttributeValue([string] $Attributes, [string] $Name) {
    $pattern = '(?i)(?:^|\s)' + [regex]::Escape($Name) + '\s*=\s*(?:"([^"]*)"|''([^'']*)'')'
    $match = [regex]::Match($Attributes, $pattern)
    if (-not $match.Success) { return $null }
    if ($match.Groups[1].Success) { return $match.Groups[1].Value }
    return $match.Groups[2].Value
}

$pluginRoot = (Resolve-Path -LiteralPath $PluginPath).Path
$manifestPath = Join-Path $pluginRoot "plugin.xml"
$schemaRoot = Join-Path $pluginRoot "user_schema_root"
$webRoot = Join-Path $pluginRoot "web_root"
if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $schemaRoot -PathType Container) -or
    -not (Test-Path -LiteralPath $webRoot -PathType Container)) {
    throw "PluginPath must contain plugin.xml, user_schema_root, and web_root."
}

$manifest = Read-SafeXml $manifestPath
if ($manifest.DocumentElement.LocalName -ne "plugin") {
    throw "plugin.xml must contain a plugin root element."
}
if (-not $PluginName) {
    $PluginName = $manifest.DocumentElement.GetAttribute("name") -replace '\s+', '_'
}
if ($PluginName -notmatch '^[A-Za-z0-9_-]+$') {
    throw "PluginName must contain only letters, digits, underscores, and hyphens."
}
if (-not $OutputDirectory) {
    $OutputDirectory = Join-Path $webRoot "admin/iisd_configuration/registrations"
}
$outputPath = Join-Path $OutputDirectory "registration_$PluginName.json"
if ((Test-Path -LiteralPath $outputPath) -and -not $Force) {
    throw "Registration already exists: $outputPath. Use -Force to replace it."
}

$schemaFields = @{}
$schemaFiles = @(Get-ChildItem -LiteralPath $schemaRoot -Filter "*.xml" -File -Recurse | Sort-Object FullName)
if ($schemaFiles.Count -eq 0) { throw "No extension schema XML files found in $schemaRoot." }
foreach ($file in $schemaFiles) {
    $schema = Read-SafeXml $file.FullName
    $extensionNode = $schema.SelectSingleNode('/*[local-name()="psExtension"]/*[local-name()="extensionname"]')
    if ($null -eq $extensionNode) { throw "Missing extensionname in $($file.FullName)." }
    $extension = $extensionNode.InnerText.Trim()
    if ($extension -notmatch $identifierPattern) { throw "Invalid extension name in $($file.FullName): $extension" }
    foreach ($table in $schema.SelectNodes('/*[local-name()="psExtension"]/*[local-name()="extendedTable"]')) {
        $core = $table.GetAttribute("coreTable")
        $dbTable = $table.GetAttribute("dbTableName")
        if ($core -notmatch $identifierPattern -or $dbTable -notmatch $identifierPattern) {
            throw "Invalid coreTable or dbTableName in $($file.FullName)."
        }
        foreach ($field in $table.SelectNodes('./*[local-name()="field"]')) {
            $name = $field.GetAttribute("name")
            $alternate = $field.GetAttribute("alternateCoreTable")
            if ($name -notmatch $identifierPattern -or ($alternate -and $alternate -notmatch $identifierPattern)) {
                throw "Invalid field or alternateCoreTable in $($file.FullName): $name"
            }
            $key = "$core.$extension.$name".ToLowerInvariant()
            if ($schemaFields.ContainsKey($key)) { throw "Duplicate schema binding: $key" }
            $label = $field.GetAttribute("comment").Trim()
            if (-not $label) { $label = $name }
            $label = $label.Replace("_", " ")
            if ($label.Length -gt 200) { throw "Field label exceeds 200 characters: $key" }
            $schemaFields[$key] = [ordered]@{
                label = $label
                field = $name
                table = $extension
                dbTableName = $dbTable
                coreTable = $core
                alternateCoreTable = $alternate
            }
        }
    }
}
if ($schemaFields.Count -eq 0) { throw "No extension fields found in $schemaRoot." }

$pages = [ordered]@{}
$registered = @{}
$fieldIds = @{}
$rowOwners = @{}
$ignoredBindings = @{}
$fragmentFiles = @(Get-ChildItem -LiteralPath $webRoot -Filter "*.txt" -File -Recurse | Sort-Object FullName)
foreach ($file in $fragmentFiles) {
    $relative = $file.FullName.Substring($webRoot.Length).TrimStart([char[]]@('/', '\')).Replace('\', '/')
    $page = switch -Regex ($relative) {
        '^admin/faculty/new\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'staff-new'; break }
        '^admin/faculty/edit\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'staff-edit'; break }
        '^admin/students/generaldemographics\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'student-demographics'; break }
        '^admin/students/edittransfer1\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'student-transfer'; break }
        '^admin/students/emergency\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'student-emergency'; break }
        default { $null }
    }
    if (-not $page) { continue }
    if ($relative.Contains("..") -or $relative.Contains("//")) { throw "Invalid fragment path: $relative" }
    $fragmentPath = "/$relative"
    $content = [System.IO.File]::ReadAllText($file.FullName)
    $content = [regex]::Replace($content, '(?s)<!--.*?-->', '')
    foreach ($row in [regex]::Matches($content, '(?is)<tr\b(?<attrs>[^>]*)>(?<body>.*?)</tr\s*>')) {
        $rowId = Get-AttributeValue $row.Groups["attrs"].Value "id"
        foreach ($control in [regex]::Matches($row.Groups["body"].Value, '(?is)<(?:input|select|textarea)\b(?<attrs>[^>]*)>')) {
            $binding = Get-AttributeValue $control.Groups["attrs"].Value "name"
            if (-not $binding -or $binding -notmatch '^\[([A-Za-z][A-Za-z0-9_]{0,63})\.([A-Za-z][A-Za-z0-9_]{0,63})\]([A-Za-z][A-Za-z0-9_]{0,63})$') {
                continue
            }
            $key = "$($Matches[1]).$($Matches[2]).$($Matches[3])".ToLowerInvariant()
            if (-not $schemaFields.ContainsKey($key)) {
                $ignoredBindings[$key] = $true
                continue
            }
            $schemaField = $schemaFields[$key]
            $expectedRow = "iisdExtension_" + ("$($schemaField.table)_$($schemaField.field)").ToLowerInvariant()
            if ($rowId -cne $expectedRow) {
                Write-Warning "Skipping ${key} on ${page}: expected row ID $expectedRow; found '$rowId'."
                continue
            }
            if ($pages.Contains($page) -and $pages[$page] -cne $fragmentPath) {
                throw "Fields for $page occur in multiple fragments; registration version 1 supports one fragment per page."
            }
            $rowKey = "$page`:$rowId".ToLowerInvariant()
            if ($rowOwners.ContainsKey($rowKey)) {
                throw "Duplicate registered row $rowId on $page in $fragmentPath."
            }
            $rowOwners[$rowKey] = $key
            $pages[$page] = $fragmentPath
            if (-not $registered.ContainsKey($key)) {
                $id = "plugin.$PluginName.$($schemaField.table).$($schemaField.field)".ToLowerInvariant()
                if ($id.Length -gt 128 -or $id -notmatch '^[A-Za-z][A-Za-z0-9_.-]{0,127}$') {
                    throw "Generated field ID is invalid or too long: $id"
                }
                if ($fieldIds.ContainsKey($id)) {
                    throw "Generated field ID is duplicated by $key and $($fieldIds[$id]): $id"
                }
                $fieldIds[$id] = $key
                $registered[$key] = [ordered]@{
                    id = $id
                    label = $schemaField.label
                    source = "extension"
                    field = $schemaField.field
                    table = $schemaField.table
                    dbTableName = $schemaField.dbTableName
                    coreTable = $schemaField.coreTable
                    alternateCoreTable = $schemaField.alternateCoreTable
                    rows = [ordered]@{}
                }
            }
            $registered[$key].rows[$page] = $rowId
        }
    }
}

foreach ($key in @($registered.Keys | Sort-Object)) {
    $rows = $registered[$key].rows
    if (($rows.Contains("staff-new") -or $rows.Contains("staff-edit")) -and
        (-not $rows.Contains("staff-new") -or -not $rows.Contains("staff-edit"))) {
        throw "Faculty field $key must have matching rows on both the new and edit pages."
    }
}
if ($registered.Count -eq 0) {
    throw "No schema fields with compatible server-rendered rows were found; no registration was written."
}
$missingFields = @($schemaFields.Keys | Where-Object { -not $registered.ContainsKey($_) } | Sort-Object)
if ($missingFields.Count) { Write-Warning ("Schema fields without compatible rows were not registered: " + ($missingFields -join ", ")) }
if ($ignoredBindings.Count) { Write-Warning ("Bindings not declared in this plugin's schema were not registered: " + (($ignoredBindings.Keys | Sort-Object) -join ", ")) }

$registration = [ordered]@{
    version = $registrationVersion
    generatorVersion = $generatorVersion
    plugin = $PluginName
    pages = $pages
    fields = @($registered.Keys | Sort-Object | ForEach-Object { $registered[$_] })
}
$json = $registration | ConvertTo-Json -Depth 10
if (-not (Test-Path -LiteralPath $OutputDirectory -PathType Container)) {
    New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
}
$outputPath = Join-Path (Resolve-Path -LiteralPath $OutputDirectory).Path "registration_$PluginName.json"
$mode = if ($Force) { [System.IO.FileMode]::Create } else { [System.IO.FileMode]::CreateNew }
$stream = [System.IO.File]::Open($outputPath, $mode, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
try {
    $writer = [System.IO.StreamWriter]::new($stream, [System.Text.UTF8Encoding]::new($false))
    try { $writer.Write($json + [Environment]::NewLine) }
    finally { $writer.Dispose() }
}
finally { $stream.Dispose() }
Write-Output "Created $outputPath ($($registered.Count) fields; schema version $registrationVersion; generator $generatorVersion)."
