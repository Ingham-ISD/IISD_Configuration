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
$generatorVersion = "3.0.0"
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

function ConvertTo-OrderedValue($Value) {
    if ($Value -is [System.Management.Automation.PSCustomObject]) {
        $result = [ordered]@{}
        foreach ($property in $Value.PSObject.Properties) {
            $result[$property.Name] = ConvertTo-OrderedValue $property.Value
        }
        return $result
    }
    if ($Value -is [array]) {
        $items = @($Value | ForEach-Object { ConvertTo-OrderedValue $_ })
        return ,$items
    }
    return $Value
}

function Get-DirectElements([string] $Markup) {
    $pattern = '(?s)<!--.*?-->|<(?<close>/)?(?<tag>[A-Za-z][A-Za-z0-9:-]*)(?<attrs>(?:"[^"]*"|''[^'']*''|[^''">])*)>'
    $voidTags = @("area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr")
    $stack = [System.Collections.Generic.List[object]]::new()
    $elements = [System.Collections.Generic.List[object]]::new()
    foreach ($match in [regex]::Matches($Markup, $pattern)) {
        if (-not $match.Groups["tag"].Success) { continue }
        $tag = $match.Groups["tag"].Value.ToLowerInvariant()
        if ($match.Groups["close"].Success) {
            if (-not $stack.Count -or $stack[$stack.Count - 1].Tag -ne $tag) {
                throw "Unbalanced markup in provider group near </$tag>."
            }
            $opening = $stack[$stack.Count - 1]
            $stack.RemoveAt($stack.Count - 1)
            if (-not $stack.Count) {
                $elements.Add([pscustomobject]@{
                    Tag = $tag; Attributes = $opening.Attributes
                    Body = $Markup.Substring($opening.End, $match.Index - $opening.End)
                })
            }
        } elseif ($tag -in $voidTags -or $match.Value -match '/\s*>$') {
            if (-not $stack.Count) {
                $elements.Add([pscustomobject]@{ Tag = $tag; Attributes = $match.Groups["attrs"].Value; Body = "" })
            }
        } else {
            $stack.Add([pscustomobject]@{ Tag = $tag; Attributes = $match.Groups["attrs"].Value; End = $match.Index + $match.Length })
        }
    }
    if ($stack.Count) { throw "Unbalanced markup in provider group." }
    return $elements.ToArray()
}

function Get-PlainLabel([string] $Markup) {
    $text = [System.Net.WebUtility]::HtmlDecode(([regex]::Replace($Markup, '(?s)<[^>]*>', ' ')))
    $text = ([regex]::Replace($text, '\s+', ' ')).Trim()
    if (-not $text -or $text -match '~\[|~\(' -or $text.Length -gt 200) { return $null }
    return $text
}

function Get-FieldKey($Field) {
    $table = if ($Field.source -eq "extension") { $Field.table } else { "" }
    return "$($Field.source):$table`:$($Field.field)".ToLowerInvariant()
}

function Get-GroupId([string] $Plugin, [string] $Page, [string] $Container) {
    $value = "$Plugin-$Page-$Container".ToLowerInvariant()
    if ($value.Length -gt 73) {
        $sha = [System.Security.Cryptography.SHA256]::Create()
        try {
            $hash = [BitConverter]::ToString($sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($value))).Replace("-", "").Substring(0, 12).ToLowerInvariant()
        } finally { $sha.Dispose() }
        $value = $value.Substring(0, 60) + "-" + $hash
    }
    return "group-$value"
}

function Test-ManagedTemplate([string] $Content, [int] $RowIndex) {
    $tables = [System.Collections.Generic.List[bool]]::new()
    foreach ($match in [regex]::Matches($Content.Substring(0, $RowIndex), '(?is)<(?<close>/)?table\b(?<attrs>[^>]*)>')) {
        if ($match.Groups["close"].Success) {
            if ($tables.Count) { $tables.RemoveAt($tables.Count - 1) }
        } else {
            $class = Get-AttributeValue $match.Groups["attrs"].Value "class"
            $tables.Add([bool]($class -and $class -cmatch '(^|\s)iisd-extension-templates($|\s)'))
        }
    }
    return $tables -contains $true
}

$pluginRoot = (Resolve-Path -LiteralPath $PluginPath).Path
$manifestPath = Join-Path $pluginRoot "plugin.xml"
$schemaRoot = Join-Path $pluginRoot "user_schema_root"
$webRoot = Join-Path $pluginRoot "web_root"
if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf) -or
    -not (Test-Path -LiteralPath $webRoot -PathType Container)) {
    throw "PluginPath must contain plugin.xml and web_root."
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

$existing = $null
$existingContent = $null
if (Test-Path -LiteralPath $outputPath -PathType Leaf) {
    try {
        $existingContent = [System.IO.File]::ReadAllText($outputPath)
        $existing = ConvertTo-OrderedValue ($existingContent | ConvertFrom-Json)
    }
    catch { throw "Existing registration cannot be read; it was not replaced: $($_.Exception.Message)" }
    if ($existing.version -ne 1 -or $existing.plugin -cne $PluginName -or
        $existing.pages -isnot [System.Collections.IDictionary] -or $existing.fields -isnot [array]) {
        throw "Existing registration has an incompatible format or plugin name; it was not replaced."
    }
}

$schemaFields = @{}
$schemaFiles = if (Test-Path -LiteralPath $schemaRoot -PathType Container) {
    @(Get-ChildItem -LiteralPath $schemaRoot -Filter "*.xml" -File -Recurse | Sort-Object FullName)
} else { @() }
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

$pages = [ordered]@{}
$registered = @{}
$fieldIds = @{}
$rowOwners = @{}
$ignoredBindings = @{}
$discovered = @{}
$providerGroups = [System.Collections.Generic.List[object]]::new()
$optionSources = [System.Collections.Generic.List[object]]::new()
$datalistSources = [System.Collections.Generic.List[object]]::new()
if ($existing) {
    foreach ($page in $existing.pages.Keys) { $pages[$page] = $existing.pages[$page] }
    foreach ($field in $existing.fields) {
        if ($field -isnot [System.Collections.IDictionary] -or
            $field.source -cnotin @("extension", "student") -or
            $field.field -notmatch $identifierPattern -or
            $field.id -notmatch '^[A-Za-z][A-Za-z0-9_.-]{0,127}$' -or
            $field.rows -isnot [System.Collections.IDictionary] -or
            ($field.source -eq "extension" -and $field.table -notmatch $identifierPattern)) {
            throw "Existing registration contains an invalid field; it was not replaced."
        }
        $key = Get-FieldKey $field
        if ($registered.ContainsKey($key) -or $fieldIds.ContainsKey($field.id)) {
            throw "Existing registration contains duplicate field identities; it was not replaced."
        }
        $registered[$key] = $field
        $fieldIds[$field.id] = $key
    }
}

function Add-DiscoveredField($Field, [string] $Page, [string] $RowId, [string] $FragmentPath) {
    $key = Get-FieldKey $Field
    $rowKey = "$Page`:$RowId".ToLowerInvariant()
    if ($rowOwners.ContainsKey($rowKey)) {
        throw "Duplicate registered row $RowId on $Page in $FragmentPath."
    }
    $rowOwners[$rowKey] = $key
    if (-not $registered.ContainsKey($key)) {
        $namePart = if ($Field.source -eq "extension") { $Field.table } else { "students" }
        $id = "plugin.$PluginName.$namePart.$($Field.field)".ToLowerInvariant()
        if ($id.Length -gt 128 -or $id -notmatch '^[A-Za-z][A-Za-z0-9_.-]{0,127}$' -or $fieldIds.ContainsKey($id)) {
            throw "Generated field ID is invalid or duplicated: $id"
        }
        $fieldIds[$id] = $key
        $Field.id = $id
        $Field.rows = [ordered]@{}
        $registered[$key] = $Field
    } elseif ($Field.source -eq "extension" -and
        ($registered[$key].coreTable -ne $Field.coreTable -or $registered[$key].dbTableName -ne $Field.dbTableName)) {
        throw "Existing field $($Field.field) conflicts with the schema; registration was not replaced."
    }
    $registered[$key].rows[$Page] = $RowId
    $discovered[$key] = $true
    return $registered[$key]
}

function Add-DatalistSource([string] $Attributes, $Field, [string] $Page, [string] $Content) {
    $list = Get-AttributeValue $Attributes "list"
    if (-not $list) { return }
    $lists = @([regex]::Matches($Content, '(?is)<datalist\b(?<attrs>[^>]*)>') | Where-Object {
        (Get-AttributeValue $_.Groups["attrs"].Value "id") -ceq $list
    })
    $listLabel = if ($lists.Count -eq 1) {
        $value = Get-AttributeValue $lists[0].Groups["attrs"].Value "aria-label"
        if (-not $value) { $value = Get-AttributeValue $lists[0].Groups["attrs"].Value "title" }
        if ($value) { [System.Net.WebUtility]::HtmlDecode($value).Trim() }
    }
    $datalistSources.Add([pscustomobject]@{
        Page = $Page; Id = $list; Field = $Field.field; Source = $Field.source; Table = $Field.table; Label = $listLabel
    })
}

$foundPages = @{}
$fragmentFiles = @(Get-ChildItem -LiteralPath $webRoot -Filter "*.txt" -File -Recurse | Sort-Object FullName)
foreach ($file in $fragmentFiles) {
    $relative = $file.FullName.Substring($webRoot.Length).TrimStart([char[]]@('/', '\')).Replace('\', '/')
    $page = switch -Regex ($relative) {
        '^admin/faculty/new\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'staff-new'; break }
        '^admin/faculty/edit\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'staff-edit'; break }
        '^admin/students/generaldemographics\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'student-demographics'; break }
        '^admin/students/edittransfer1\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'student-edittransfer1'; break }
        '^admin/students/emergency\.[A-Za-z0-9_.-]+\.content\.[A-Za-z0-9_.-]+\.txt$' { 'student-emergency'; break }
        default { $null }
    }
    if (-not $page) { continue }
    if ($relative.Contains("..") -or $relative.Contains("//")) { throw "Invalid fragment path: $relative" }
    $fragmentPath = "/$relative"
    $content = [System.IO.File]::ReadAllText($file.FullName)
    $content = [regex]::Replace($content, '(?s)<!--.*?-->', '')
    foreach ($textarea in [regex]::Matches($content, '(?is)<textarea\b(?<attrs>[^>]*)>(?<body>.*?)</textarea\s*>')) {
        $body = $textarea.Groups["body"].Value
        if ($body -notmatch '(?i)~\[x:codesetoptions\s*;') { continue }
        $optionId = Get-AttributeValue $textarea.Groups["attrs"].Value "id"
        $typeMatch = [regex]::Match($body, '(?i)(?:^|;)\s*codetype\s*=\s*([^;\]]+)')
        $bindingMatch = [regex]::Match($body, '(?i)~\(\[(?<core>[A-Za-z][A-Za-z0-9_]*|01|05)(?:\.(?<table>[A-Za-z][A-Za-z0-9_]*))?\](?<field>[A-Za-z][A-Za-z0-9_]*)\)')
        if (-not $optionId -or -not $typeMatch.Success -or -not $bindingMatch.Success) {
            Write-Warning "CodeSet options in $fragmentPath lack an unambiguous ID, type, or binding; review them manually."
            continue
        }
        $optionSources.Add([pscustomobject]@{
            Page = $page; Id = $optionId; CodeType = $typeMatch.Groups[1].Value.Trim()
            Core = $bindingMatch.Groups["core"].Value; Table = $bindingMatch.Groups["table"].Value
            Field = $bindingMatch.Groups["field"].Value
        })
    }
    foreach ($row in [regex]::Matches($content, '(?is)<tr\b(?<attrs>[^>]*)>(?<body>.*?)</tr\s*>')) {
        $rowId = Get-AttributeValue $row.Groups["attrs"].Value "id"
        $rowBody = $row.Groups["body"].Value
        if ($page -like 'student-*' -and $rowBody -match '(?is)<div\b[^>]*\bid\s*=\s*["'']iisdExtension_') {
            if (-not (Test-ManagedTemplate $content $row.Index)) {
                throw "Provider group on $page must be inside an iisd-extension-templates table in $fragmentPath."
            }
            $cells = @(Get-DirectElements $rowBody | Where-Object { $_.Tag -in @("td", "th") })
            if ($cells.Count -ne 2 -or $rowId -cnotmatch '^[A-Za-z][A-Za-z0-9_-]{0,79}$') {
                throw "Provider group on $page must have a valid row ID and exactly two cells in $fragmentPath."
            }
            $label = Get-PlainLabel $cells[0].Body
            if (-not $label) {
                Write-Warning "Provider group $rowId on $page has no unambiguous plain-text label; register it manually."
                continue
            }
            $divs = @(Get-DirectElements $cells[1].Body | Where-Object { $_.Tag -eq "div" })
            $members = [System.Collections.Generic.List[object]]::new()
            $validGroup = $divs.Count -gt 0
            foreach ($div in $divs) {
                $divId = Get-AttributeValue $div.Attributes "id"
                $controls = @([regex]::Matches($div.Body, '(?is)<(?:input|select|textarea)\b(?<attrs>[^>]*)>'))
                $binding = if ($controls.Count) { Get-AttributeValue $controls[0].Groups["attrs"].Value "name" } else { $null }
                if (-not $binding -or $binding -notmatch '^\[([A-Za-z][A-Za-z0-9_]{0,63})\.([A-Za-z][A-Za-z0-9_]{0,63})\]([A-Za-z][A-Za-z0-9_]{0,63})$') {
                    $validGroup = $false
                    continue
                }
                $bindingKey = "$($Matches[1]).$($Matches[2]).$($Matches[3])".ToLowerInvariant()
                if (-not $schemaFields.ContainsKey($bindingKey)) {
                    $validGroup = $false
                    $ignoredBindings[$bindingKey] = $true
                    continue
                }
                $schemaField = $schemaFields[$bindingKey]
                $expectedRow = "iisdExtension_" + ("$($schemaField.table)_$($schemaField.field)").ToLowerInvariant()
                if ($divId -cne $expectedRow) { $validGroup = $false; continue }
                $members.Add([pscustomobject]@{ Field = $schemaField; RowId = $divId; Attributes = $controls[0].Groups["attrs"].Value })
            }
            $allControls = @([regex]::Matches($cells[1].Body, '(?is)<(?:input|select|textarea)\b'))
            $divControlCount = 0
            foreach ($div in $divs) { $divControlCount += [regex]::Matches($div.Body, '(?is)<(?:input|select|textarea)\b').Count }
            if (-not $validGroup -or $members.Count -ne $divs.Count -or $allControls.Count -ne $divControlCount) {
                Write-Warning "Provider group $rowId on $page has ambiguous members or bindings; register it manually."
                continue
            }
            if ($foundPages.ContainsKey($page) -and $foundPages[$page] -cne $fragmentPath) {
                throw "Fields for $page occur in multiple fragments; registration version 1 supports one fragment per page."
            }
            $foundPages[$page] = $fragmentPath
            $pages[$page] = $fragmentPath
            $memberIds = @($members | ForEach-Object {
                $f = [ordered]@{ label = $_.Field.label; source = "extension"; field = $_.Field.field
                    table = $_.Field.table; dbTableName = $_.Field.dbTableName; coreTable = $_.Field.coreTable
                    alternateCoreTable = $_.Field.alternateCoreTable }
                $added = Add-DiscoveredField $f $page $_.RowId $fragmentPath
                Add-DatalistSource $_.Attributes $added $page $content
                $added.id
            })
            $providerGroups.Add([ordered]@{ id = (Get-GroupId $PluginName $page $rowId); page = $page
                label = $label; layout = "horizontal"; containerId = $rowId; members = $memberIds })
            continue
        }
        if ($page -like 'student-*' -and $rowId -cmatch '^iisdStudent_([a-z0-9_]+)$') {
            $suffix = $Matches[1]
            $controls = @([regex]::Matches($rowBody, '(?is)<(?:input|select|textarea)\b(?<attrs>[^>]*)>'))
            $binding = if ($controls.Count) { Get-AttributeValue $controls[0].Groups["attrs"].Value "name" } else { $null }
            $nativeField = $null
            if ($binding -match '^(?:\[(?:Students|01)\])?([A-Za-z][A-Za-z0-9_]{0,63})$') { $nativeField = $Matches[1] }
            elseif ($binding -match '^\[Students\.[A-Za-z][A-Za-z0-9_]{0,63}\]([A-Za-z][A-Za-z0-9_]{0,63})$') { $nativeField = $Matches[1] }
            elseif (-not $controls.Count -and $rowBody -match '~\((balance1)\)') { $nativeField = $Matches[1] }
            $expected = if ($nativeField -eq "balance1") { "lunchbalance" } elseif ($nativeField -eq "attendance_letter") { "attendancelettersent" } else { $nativeField }
            if (-not $nativeField -or $suffix -cne $expected.ToLowerInvariant()) {
                Write-Warning "Student row $rowId on $page has an ambiguous binding or ID; register it manually."
                continue
            }
            if ($foundPages.ContainsKey($page) -and $foundPages[$page] -cne $fragmentPath) {
                throw "Fields for $page occur in multiple fragments; registration version 1 supports one fragment per page."
            }
            $foundPages[$page] = $fragmentPath
            $pages[$page] = $fragmentPath
            $cell = [regex]::Match($rowBody, '(?is)<t[dh]\b[^>]*>(.*?)</t[dh]\s*>')
            $label = if ($cell.Success) { Get-PlainLabel $cell.Groups[1].Value } else { $null }
            if (-not $label) { $label = $nativeField.Replace("_", " ") }
            $field = [ordered]@{ label = $label; source = "student"; field = $nativeField; coreTable = "Students" }
            if ($binding -match '^\[Students\.') { $field.binding = $binding }
            $registeredField = Add-DiscoveredField $field $page $rowId $fragmentPath
            if ($controls.Count) { Add-DatalistSource $controls[0].Groups["attrs"].Value $registeredField $page $content }
            continue
        }
        foreach ($control in [regex]::Matches($rowBody, '(?is)<(?:input|select|textarea)\b(?<attrs>[^>]*)>')) {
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
            if ($foundPages.ContainsKey($page) -and $foundPages[$page] -cne $fragmentPath) {
                throw "Fields for $page occur in multiple fragments; registration version 1 supports one fragment per page."
            }
            $foundPages[$page] = $fragmentPath
            $pages[$page] = $fragmentPath
            $field = [ordered]@{ label = $schemaField.label; source = "extension"; field = $schemaField.field
                table = $schemaField.table; dbTableName = $schemaField.dbTableName; coreTable = $schemaField.coreTable
                alternateCoreTable = $schemaField.alternateCoreTable }
            $added = Add-DiscoveredField $field $page $rowId $fragmentPath
            Add-DatalistSource $control.Groups["attrs"].Value $added $page $content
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
foreach ($page in $pages.Keys) {
    if ($page -cnotin @("staff-new", "staff-edit", "student-demographics", "student-edittransfer1", "student-emergency") -or
        $pages[$page] -cnotmatch '^/[A-Za-z0-9_./-]+\.txt$' -or
        $pages[$page].Contains("..") -or $pages[$page].Contains("//")) {
        throw "Invalid registration page or fragment: $page."
    }
}
foreach ($field in $registered.Values) {
    if ($field.label -isnot [string] -or -not $field.label.Trim() -or $field.label.Length -gt 200 -or
        $field.coreTable -notmatch $identifierPattern -or -not $field.rows.Count -or
        ($field.source -eq "extension" -and $field.dbTableName -notmatch $identifierPattern) -or
        ($field.alternateCoreTable -and $field.alternateCoreTable -notmatch $identifierPattern)) {
        throw "Invalid registration metadata for $($field.field); registration was not replaced."
    }
    $expectedRow = if ($field.source -eq "extension") {
        "iisdExtension_" + ("$($field.table)_$($field.field)").ToLowerInvariant()
    } else {
        $name = $field.field.ToLowerInvariant()
        if ($name -eq "balance1") { $name = "lunchbalance" }
        if ($name -eq "attendance_letter") { $name = "attendancelettersent" }
        "iisdStudent_$name"
    }
    foreach ($page in $field.rows.Keys) {
        if (-not $pages.Contains($page) -or $field.rows[$page] -cne $expectedRow -or
            ($field.source -eq "student" -and $page -like 'staff-*')) {
            throw "Invalid row for $($field.field) on $page; registration was not replaced."
        }
    }
}
if ($registered.Count -eq 0) {
    throw "No compatible server-rendered fields were found; no registration was written."
}
$missingFields = @($schemaFields.Keys | Where-Object {
    $item = $schemaFields[$_]
    -not $registered.ContainsKey((Get-FieldKey ([ordered]@{ source = "extension"; table = $item.table; field = $item.field })))
} | Sort-Object)
if ($missingFields.Count) { Write-Warning ("Schema fields without compatible rows were not registered: " + ($missingFields -join ", ")) }
if ($ignoredBindings.Count) { Write-Warning ("Bindings not declared in this plugin's schema could not be inferred automatically; review existing metadata or add it manually: " + (($ignoredBindings.Keys | Sort-Object) -join ", ")) }
if ($existing) {
    $manualFields = @($registered.Keys | Where-Object { -not $discovered.ContainsKey($_) })
    if ($manualFields.Count) {
        Write-Warning ("Existing fields not inferred from fragments were preserved; review them: " + (($manualFields | Sort-Object) -join ", "))
    }
}

$groups = [System.Collections.Generic.List[object]]::new()
if ($existing -and $existing.Contains("columnGroups")) {
    if ($existing.columnGroups -isnot [array]) { throw "Existing columnGroups must be an array; registration was not replaced." }
    foreach ($group in $existing.columnGroups) { $groups.Add($group) }
}
foreach ($group in $providerGroups) {
    $matches = @($groups | Where-Object { $_.page -eq $group.page -and $_.containerId -eq $group.containerId })
    if ($matches.Count -gt 1) { throw "Duplicate existing provider group for $($group.containerId); registration was not replaced." }
    if ($matches.Count) {
        $matches[0].members = $group.members
    } else {
        $groups.Add($group)
    }
}
$groupIds = @{}
$groupContainers = @{}
$groupMembers = @{}
foreach ($group in $groups) {
    if ($group -isnot [System.Collections.IDictionary] -or $group.id -notmatch '^group-[A-Za-z0-9_-]{1,73}$' -or
        $group.page -notlike 'student-*' -or -not $pages.Contains($group.page) -or
        $group.containerId -notmatch '^[A-Za-z][A-Za-z0-9_-]{0,79}$' -or
        $group.layout -cne "horizontal" -or $group.label -isnot [string] -or -not $group.label.Trim() -or
        $group.label.Length -gt 200 -or $group.members -isnot [array] -or -not $group.members.Count) {
        throw "Existing provider group is invalid; registration was not replaced."
    }
    $groupKey = "$($group.page):$($group.containerId)"
    if ($groupIds.ContainsKey($group.id) -or $groupContainers.ContainsKey($groupKey)) {
        throw "Duplicate provider group ID or container; registration was not replaced."
    }
    $groupIds[$group.id] = $true
    $groupContainers[$groupKey] = $true
    foreach ($member in $group.members) {
        if (-not $fieldIds.ContainsKey($member)) { throw "Provider group $($group.id) references unknown field $member." }
        $field = $registered[$fieldIds[$member]]
        $memberKey = "$($group.page):$member"
        if ($groupMembers.ContainsKey($memberKey) -or $field.source -ne "extension" -or -not $field.rows.Contains($group.page)) {
            throw "Provider group $($group.id) has an invalid or duplicate member $member."
        }
        $groupMembers[$memberKey] = $true
    }
}

$codeSets = [System.Collections.Generic.List[object]]::new()
if ($existing -and $existing.Contains("codeSets")) {
    if ($existing.codeSets -isnot [array]) { throw "Existing codeSets must be an array; registration was not replaced." }
    foreach ($entry in $existing.codeSets) { $codeSets.Add($entry) }
}
foreach ($option in $optionSources) {
    if (@($optionSources | Where-Object { $_.Page -eq $option.Page -and $_.Id -ceq $option.Id }).Count -ne 1) {
        Write-Warning "CodeSet options ID $($option.Id) is duplicated on $($option.Page); review it manually."
        continue
    }
    if ($option.Page -notin @("student-demographics", "staff-new", "staff-edit")) {
        Write-Warning "CodeSet $($option.Id) on $($option.Page) is not supported; review it manually."
        continue
    }
    $matches = @($registered.Values | Where-Object {
        $_.field -eq $option.Field -and $_.rows.Contains($option.Page) -and
        (($option.Table -and $_.source -eq "extension" -and $_.table -eq $option.Table -and
          ($_.coreTable -eq $option.Core -or $_.alternateCoreTable -eq $option.Core)) -or
         (-not $option.Table -and $_.source -eq "student" -and $option.Core -in @("Students", "01")))
    })
    if ($matches.Count -ne 1) {
        $alreadyKnown = @($codeSets | Where-Object { $_.optionsId -eq $option.Id }).Count -gt 0
        if (-not $alreadyKnown) {
            Write-Warning "CodeSet $($option.Id) on $($option.Page) cannot be linked unambiguously to a registered field; add its metadata manually."
        }
        continue
    }
    $field = $matches[0]
    $existingOptions = @($codeSets | Where-Object {
        $_.source -eq $field.source -and $_.field -eq $field.field -and
        ($field.source -ne "extension" -or $_.table -eq $field.table) -and
        ($(if ($option.Page -like "staff-*") { -not $_.page } else { $_.page -eq $option.Page }))
    })
    if ($existingOptions.Count) {
        if (@($existingOptions | Where-Object {
            $_.optionsId -cne $option.Id -or ($_.codeType -and $_.codeType -cne $option.CodeType)
        }).Count) {
            Write-Warning "Existing CodeSet metadata for $($field.field) differs from $($option.Id); review it."
        }
        continue
    }
    if ($option.Page -like "staff-*") {
        $counterpart = if ($option.Page -eq "staff-new") { "staff-edit" } else { "staff-new" }
        $other = @($optionSources | Where-Object {
            $_.Page -eq $counterpart -and $_.Id -ceq $option.Id -and $_.CodeType -ceq $option.CodeType -and
            $_.Core -eq $option.Core -and $_.Table -eq $option.Table -and $_.Field -eq $option.Field
        })
        if ($field.source -ne "extension" -or $other.Count -ne 1 -or -not $field.rows.Contains($counterpart)) {
            Write-Warning "CodeSet $($option.Id) must match an extension field and options on both staff pages; review it manually."
            continue
        }
    }
    if ($option.Id -notmatch '^[A-Za-z][A-Za-z0-9_-]{0,159}$' -or
        -not $option.CodeType -or $option.CodeType.Length -gt 200) {
        Write-Warning "CodeSet $($option.Id) has an invalid ID or type; review it manually."
        continue
    }
    $entry = [ordered]@{ key = $field.field.ToLowerInvariant(); source = $field.source; field = $field.field; optionsId = $option.Id }
    if ($field.source -eq "extension") { $entry.table = $field.table }
    if ($option.Page -like "staff-*") { $entry.legacyLabel = $field.label }
    else { $entry.page = $option.Page; $entry.optionsKind = "codeset" }
    $entry.codeType = $option.CodeType
    if (@($codeSets | Where-Object { $_.key -eq $entry.key -or $_.optionsId -eq $entry.optionsId }).Count) {
        Write-Warning "CodeSet $($option.Id) conflicts with existing metadata; review it manually."
        continue
    }
    $codeSets.Add($entry)
}
foreach ($list in $datalistSources) {
    if (@($codeSets | Where-Object {
        $_.page -eq $list.Page -and $_.optionsId -eq $list.Id -and $_.field -eq $list.Field -and
        $_.source -eq $list.Source -and ($list.Source -ne "extension" -or $_.table -eq $list.Table)
    }).Count) {
        continue
    }
    if ($list.Page -cne "student-demographics" -or $list.Id -notmatch '^[A-Za-z][A-Za-z0-9_-]{0,159}$' -or
        -not $list.Label -or $list.Label.Length -gt 200 -or $list.Label -match '~\[|~\(') {
        Write-Warning "Datalist $($list.Id) needs a descriptive listLabel; add its metadata manually."
        continue
    }
    $entry = [ordered]@{ page = $list.Page; key = $list.Field.ToLowerInvariant(); source = $list.Source
        field = $list.Field; optionsId = $list.Id; optionsKind = "datalist"; listLabel = $list.Label }
    if ($list.Source -eq "extension") { $entry.table = $list.Table }
    if (@($codeSets | Where-Object { $_.key -eq $entry.key -or $_.optionsId -eq $entry.optionsId }).Count) {
        Write-Warning "Datalist $($list.Id) conflicts with existing metadata; review it manually."
        continue
    }
    $codeSets.Add($entry)
}
$codeSetKeys = @{}
$codeSetIds = @{}
$codeSetFields = @{}
foreach ($entry in $codeSets) {
    if ($entry -isnot [System.Collections.IDictionary] -or $entry.key -notmatch $identifierPattern -or
        $entry.field -notmatch $identifierPattern -or $entry.optionsId -notmatch '^[A-Za-z][A-Za-z0-9_-]{0,159}$' -or
        ($entry.codeType -and ($entry.codeType -isnot [string] -or -not $entry.codeType.Trim() -or $entry.codeType.Length -gt 200))) {
        throw "Invalid CodeSet metadata; registration was not replaced."
    }
    if ($entry.Contains("page")) {
        if ($entry.page -cne "student-demographics" -or -not $pages.Contains($entry.page) -or
            $entry.source -cnotin @("student", "extension") -or
            $entry.optionsKind -cnotin @("codeset", "datalist") -or
            ($entry.optionsKind -ceq "codeset" -and -not $entry.codeType) -or
            ($entry.optionsKind -ceq "datalist" -and
                ($entry.listLabel -isnot [string] -or -not $entry.listLabel.Trim() -or $entry.listLabel.Length -gt 200))) {
            throw "Invalid student option metadata for $($entry.key); registration was not replaced."
        }
        $key = Get-FieldKey $entry
        if (-not $registered.ContainsKey($key) -or -not $registered[$key].rows.Contains($entry.page)) {
            throw "Student option metadata $($entry.key) requires a matching field; registration was not replaced."
        }
    } else {
        if ($entry.source -cnotin @("standard", "extension") -or
            $entry.legacyLabel -isnot [string] -or -not $entry.legacyLabel.Trim() -or $entry.legacyLabel.Length -gt 200 -or
            -not $pages.Contains("staff-new") -or -not $pages.Contains("staff-edit")) {
            throw "Invalid staff CodeSet metadata for $($entry.key); registration was not replaced."
        }
        if ($entry.source -ceq "standard") {
            if ($entry.rowId -notmatch '^[A-Za-z][A-Za-z0-9_-]{0,159}$' -or
                $entry.validationKey -notmatch '^[A-Za-z][A-Za-z0-9_.-]{0,127}$') {
                throw "Invalid standard staff CodeSet metadata for $($entry.key); registration was not replaced."
            }
        } else {
            $key = Get-FieldKey $entry
            if (-not $registered.ContainsKey($key) -or -not $registered[$key].rows.Contains("staff-new") -or
                -not $registered[$key].rows.Contains("staff-edit")) {
                throw "Staff CodeSet metadata $($entry.key) requires matching fields on both pages; registration was not replaced."
            }
        }
    }
    $targetPages = if ($entry.Contains("page")) { @($entry.page) } else { @("staff-new", "staff-edit") }
    foreach ($page in $targetPages) {
        $key = "$page`:$($entry.key)"
        $id = "$page`:$($entry.optionsId)"
        $fieldKey = "$page`:$(Get-FieldKey $entry)"
        if ($codeSetKeys.ContainsKey($key) -or $codeSetIds.ContainsKey($id) -or $codeSetFields.ContainsKey($fieldKey)) {
            throw "Duplicate CodeSet metadata for $($entry.key) on $page; registration was not replaced."
        }
        $codeSetKeys[$key] = $true
        $codeSetIds[$id] = $true
        $codeSetFields[$fieldKey] = $true
    }
}

$registration = [ordered]@{
    version = $registrationVersion
    generatorVersion = $generatorVersion
    plugin = $PluginName
    pages = $pages
    fields = @($registered.Keys | Sort-Object | ForEach-Object { $registered[$_] })
}
if ($groups.Count) { $registration.columnGroups = $groups.ToArray() }
if ($codeSets.Count) { $registration.codeSets = $codeSets.ToArray() }
if ($existing) {
    foreach ($key in $existing.Keys) {
        if (-not $registration.Contains($key)) { $registration[$key] = $existing[$key] }
    }
}
$json = $registration | ConvertTo-Json -Depth 100 -WarningAction Stop
if (-not (Test-Path -LiteralPath $OutputDirectory -PathType Container)) {
    New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
}
$outputPath = Join-Path (Resolve-Path -LiteralPath $OutputDirectory).Path "registration_$PluginName.json"
$temporaryPath = Join-Path (Split-Path -Parent $outputPath) (".registration-$([guid]::NewGuid().ToString('N')).tmp")
try {
    [System.IO.File]::WriteAllText($temporaryPath, $json + [Environment]::NewLine, [System.Text.UTF8Encoding]::new($false))
    if ($existing) {
        if (-not (Test-Path -LiteralPath $outputPath -PathType Leaf) -or
            [System.IO.File]::ReadAllText($outputPath) -cne $existingContent) {
            throw "Existing registration changed while building; it was not replaced."
        }
        [System.IO.File]::Replace($temporaryPath, $outputPath, [System.Management.Automation.Language.NullString]::Value)
    } else {
        [System.IO.File]::Move($temporaryPath, $outputPath)
    }
}
finally {
    if (Test-Path -LiteralPath $temporaryPath -PathType Leaf) {
        Remove-Item -LiteralPath $temporaryPath -Force
    }
}
Write-Output "Created $outputPath ($($registered.Count) fields; schema version $registrationVersion; generator $generatorVersion)."
