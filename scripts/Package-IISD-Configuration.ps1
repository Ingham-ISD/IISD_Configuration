$ErrorActionPreference = "Stop"

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$pluginRoot = Join-Path $projectRoot "IISD_Configuration"
$manifestPath = Join-Path $pluginRoot "plugin.xml"
$manifest = [System.IO.File]::ReadAllText($manifestPath)
$versionMatches = [regex]::Matches($manifest, 'version="(\d+)\.(\d+)\.(\d+)"')
if ($versionMatches.Count -ne 1) {
    throw "Expected exactly one three-part plugin version in plugin.xml."
}

$versionMatch = $versionMatches[0]
$currentVersion = $versionMatch.Value.Substring(9, $versionMatch.Value.Length - 10)
$parts = $currentVersion.Split(".")
$patch = [int]::Parse($parts[2], [Globalization.CultureInfo]::InvariantCulture)
$nextVersion = "{0}.{1}.{2}" -f $parts[0], $parts[1], ($patch + 1)
$archivesDirectory = Join-Path $projectRoot "archives"
$archivePath = Join-Path $archivesDirectory "IISD_Configuration_v$nextVersion.zip"
if (Test-Path -LiteralPath $archivePath) {
    throw "The output archive already exists: $archivePath"
}

$cacheVersionFiles = @(
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\settings_staff_demographics.html"; Count = 4; Packaged = $true },
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\scripts\staff-settings.js"; Count = 1; Packaged = $true },
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\scripts\staff-edit.js"; Count = 1; Packaged = $true },
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\settings_student_demographics.html"; Count = 4; Packaged = $true },
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\settings_student_edittransfer1.html"; Count = 4; Packaged = $true },
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\settings_student_emergency.html"; Count = 4; Packaged = $true },
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\scripts\student-settings.js"; Count = 1; Packaged = $true },
    @{ Path = "IISD_Configuration\web_root\admin\iisd_configuration\scripts\student-edit.js"; Count = 1; Packaged = $true },
    @{ Path = "IISD_Student_Extensions\web_root\admin\students\generaldemographics.iisd_configuration.content.footer.txt"; Count = 2; Packaged = $false },
    @{ Path = "IISD_Student_Extensions\web_root\admin\students\edittransfer1.iisd_configuration.content.footer.txt"; Count = 2; Packaged = $false },
    @{ Path = "IISD_Student_Extensions\web_root\admin\students\emergency.iisd_configuration.content.footer.txt"; Count = 2; Packaged = $false },
    @{ Path = "IISD_Staff_Extensions\web_root\admin\faculty\edit.iisd_configuration.content.footer.txt"; Count = 2; Packaged = $false },
    @{ Path = "IISD_Staff_Extensions\web_root\admin\faculty\new.iisd_configuration.content.footer.txt"; Count = 2; Packaged = $false }
)
$documentationFiles = @(
    "docs\architecture.md",
    "docs\field-mappings-and-runtime.md",
    "docs\faculty_demographics\architecture.md",
    "docs\faculty_demographics\field-mappings-and-runtime.md"
)
$updatedFiles = @{}
$updatedFiles["IISD_Configuration\plugin.xml"] = $manifest -replace [regex]::Escape($versionMatch.Value), "version=`"$nextVersion`""

foreach ($cacheFile in $cacheVersionFiles) {
    $relativePath = $cacheFile.Path
    $path = Join-Path $projectRoot $relativePath
    $content = [System.IO.File]::ReadAllText($path)
    $oldReference = "?v=$currentVersion"
    if ([regex]::Matches($content, [regex]::Escape($oldReference)).Count -ne $cacheFile.Count) {
        throw "Expected exactly $($cacheFile.Count) $oldReference cache references in $relativePath."
    }
    $updatedFiles[$relativePath] = $content.Replace($oldReference, "?v=$nextVersion")
}

foreach ($relativePath in $documentationFiles) {
    $path = Join-Path $projectRoot $relativePath
    $content = [System.IO.File]::ReadAllText($path)
    $updatedFiles[$relativePath] = $content.Replace($currentVersion, $nextVersion)
}

$temporaryArchivePath = Join-Path $projectRoot ".IISD_Configuration_v$nextVersion.building.zip"
if (Test-Path -LiteralPath $temporaryArchivePath) {
    throw "Temporary build archive already exists: $temporaryArchivePath"
}

$rootArchives = @(Get-ChildItem -LiteralPath $projectRoot -File -Filter "IISD_Configuration*.zip")
foreach ($rootArchive in $rootArchives) {
    $archiveDestination = Join-Path $archivesDirectory $rootArchive.Name
    if (Test-Path -LiteralPath $archiveDestination) {
        throw "Cannot archive $($rootArchive.Name); destination already exists: $archiveDestination"
    }
}

$utf8NoBom = [System.Text.UTF8Encoding]::new($false)
try {
    foreach ($relativePath in $updatedFiles.Keys) {
        [System.IO.File]::WriteAllText(
            (Join-Path $projectRoot $relativePath),
            $updatedFiles[$relativePath],
            $utf8NoBom
        )
    }

    Push-Location $pluginRoot
    try {
        Compress-Archive `
            -Path ".\plugin.xml", ".\pagecataloging", ".\web_root", ".\MessageKeys" `
            -DestinationPath $temporaryArchivePath `
            -CompressionLevel Optimal
    }
    finally {
        Pop-Location
    }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $archive = [System.IO.Compression.ZipFile]::OpenRead($temporaryArchivePath)
    try {
        $entries = @($archive.Entries)
        $entryNames = $entries | ForEach-Object { $_.FullName }
        $requiredEntries = @(
            "plugin.xml",
            "MessageKeys/iisd_configuration.US_en.properties",
            "pagecataloging/iisdConfiguration.json",
            "web_root/admin/iisd_configuration/settings_staff_demographics.html",
            "web_root/admin/iisd_configuration/scripts/settings-import-export.js",
            "web_root/admin/iisd_configuration/scripts/registrations.js",
            "web_root/admin/iisd_configuration/registrations/index.json",
            "web_root/admin/iisd_configuration/staff-demographics-default-column-groups.json",
            "web_root/admin/iisd_configuration/scripts/staff-demographics-definition.js",
            "web_root/admin/iisd_configuration/scripts/staff-settings.js",
            "web_root/admin/iisd_configuration/scripts/staff-edit.js",
            "web_root/wildcards/iisd_configuration_styles.txt",
            "web_root/admin/iisd_configuration/settings_student_demographics.html",
            "web_root/admin/iisd_configuration/scripts/student-demographics-definition.js",
            "web_root/admin/iisd_configuration/settings_student_edittransfer1.html",
            "web_root/admin/iisd_configuration/scripts/student-edittransfer1-definition.js",
            "web_root/admin/iisd_configuration/settings_student_emergency.html",
            "web_root/admin/iisd_configuration/scripts/student-emergency-definition.js",
            "web_root/admin/iisd_configuration/scripts/student-settings.js",
            "web_root/admin/iisd_configuration/scripts/student-edit.js",
            "web_root/admin/iisd_configuration/student-demographics-default-column-groups.json"
        )
        foreach ($requiredEntry in $requiredEntries) {
            if ($entryNames -notcontains $requiredEntry) {
                throw "Package is missing required entry: $requiredEntry"
            }
        }

        foreach ($groupFile in @(
            "web_root/admin/iisd_configuration/staff-demographics-default-column-groups.json",
            "web_root/admin/iisd_configuration/student-demographics-default-column-groups.json"
        )) {
            $defaultGroupsEntry = $archive.GetEntry($groupFile)
            $defaultGroupsReader = [System.IO.StreamReader]::new($defaultGroupsEntry.Open())
            try {
                $defaultGroupsConfig = $defaultGroupsReader.ReadToEnd() | ConvertFrom-Json
            }
            finally {
                $defaultGroupsReader.Dispose()
            }
            if ($defaultGroupsConfig.version -ne 1 -or $null -eq $defaultGroupsConfig.groups) {
                throw "$groupFile must contain version 1 and a groups array."
            }
        }

        $manifestEntry = $archive.GetEntry("plugin.xml")
        $manifestReader = [System.IO.StreamReader]::new($manifestEntry.Open())
        try {
            $packagedManifest = $manifestReader.ReadToEnd()
        }
        finally {
            $manifestReader.Dispose()
        }
        if ($packagedManifest -notmatch ('version="' + [regex]::Escape($nextVersion) + '"')) {
            throw "Package manifest does not declare version $nextVersion."
        }

        foreach ($cacheFile in $cacheVersionFiles) {
            if (-not $cacheFile.Packaged) { continue }
            $relativePath = $cacheFile.Path
            $entryName = $relativePath.Substring("IISD_Configuration\".Length).Replace("\", "/")
            $entry = $archive.GetEntry($entryName)
            $reader = [System.IO.StreamReader]::new($entry.Open())
            try {
                $content = $reader.ReadToEnd()
            }
            finally {
                $reader.Dispose()
            }
            if ([regex]::Matches($content, [regex]::Escape("?v=$nextVersion")).Count -ne $cacheFile.Count) {
                throw "Package has a stale cache version in $entryName."
            }
        }
    }
    finally {
        $archive.Dispose()
    }

    if (-not (Test-Path -LiteralPath $archivesDirectory)) {
        New-Item -ItemType Directory -Path $archivesDirectory | Out-Null
    }
    foreach ($rootArchive in $rootArchives) {
        Move-Item -LiteralPath $rootArchive.FullName -Destination (Join-Path $archivesDirectory $rootArchive.Name)
    }
    Move-Item -LiteralPath $temporaryArchivePath -Destination $archivePath

    $archives = @(Get-ChildItem -LiteralPath $archivesDirectory -File -Filter "*.zip" |
        Sort-Object -Property @{ Expression = "LastWriteTime"; Descending = $true },
            @{ Expression = "Name"; Descending = $true })
    if ($archives.Count -gt 10) {
        foreach ($oldArchive in $archives | Select-Object -Skip 10) {
            Remove-Item -LiteralPath $oldArchive.FullName -Force
        }
    }

    Write-Output "Updated plugin version: $currentVersion -> $nextVersion"
    Write-Output "Created install package: $archivePath"
    Write-Output "Repackage and redeploy both extension plugins for their updated script URLs."
    Write-Output "Retained the 10 most recent ZIP files in $archivesDirectory"
}
catch {
    foreach ($relativePath in $updatedFiles.Keys) {
        [System.IO.File]::WriteAllText(
            (Join-Path $projectRoot $relativePath),
            $updatedFiles[$relativePath] -replace [regex]::Escape($nextVersion), $currentVersion,
            $utf8NoBom
        )
    }
    if (Test-Path -LiteralPath $temporaryArchivePath) {
        Remove-Item -LiteralPath $temporaryArchivePath -Force
    }
    throw
}
