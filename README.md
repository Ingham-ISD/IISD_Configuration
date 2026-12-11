# IISD Configuration

PowerSchool SIS plugins for configurable field ordering on faculty create/edit, student general demographics, student transfer edit, and student emergency pages.

The repository is split into three package roots:

- `IISD_Configuration/`: settings, preferences, field catalogs, shared movement scripts, and page fragments that load the main runtime and apply page styling.
- `IISD_Staff_Extensions/`: faculty schema, labels, and extension-field controls.
- `IISD_Student_Extensions/`: student schema, labels, extension-field controls, and the independent district-home layout.
- `RegistrationBuilder/`: a PowerShell utility to generate registration metadata from extension schemas and compatible fragments.

The main-plugin page fragments load its scripts and styling; extension fragments provide extension-specific fields and controls. Install the main plugin and the relevant extension plugin together. All three packages retain the original MessageKeys filename with disjoint keys; verify that PowerSchool merges them correctly on the target version.

Each extension package includes a manifest at `web_root/admin/iisd_configuration/registrations/registration_<plugin_name>.json`. Add its filename to `IISD_Configuration/web_root/admin/iisd_configuration/registrations/index.json` before packaging the main plugin; remove entries for plugins that are not installed. Settings pages load the index and listed files, check duplicates and invalid entries, and add supported new fields to the available-field catalog. An administrator can add a field to mappings, reorder or group it, and save; existing saved layouts are not changed automatically. Loading failures and conflicts are shown on the settings page and logged in the browser.

The `pages` map identifies package footer fragments and each field's `rows` map identifies the corresponding server-rendered row IDs. Faculty fields must have compatible rows on both new and edit pages. Extension row IDs must be `iisdExtension_<lowercase extension name>_<lowercase field>`; student-source rows must follow the existing `iisdStudent_<lowercase field>` convention. The files are metadata: they do not create database fields or load fragments. The provider plugin must install the fragment on the actual PowerSchool page so its bindings are rendered before the shared movement script runs. Verify this integration and persisted values in a non-production SIS.

The student manifest also describes native and Michigan fields for which its fragments supply controls; those fields are not created by this plugin. Concussion Awareness retains its current `student` catalog source, with its actual extension form binding recorded separately.

See [Registration Builder](RegistrationBuilder/README.md) for generation, limitations, and registration format and generator versioning.

**Upgrade caution:** moving existing schemas between plugins may affect ownership or data. Do not uninstall or upgrade the existing installation until the migration and preservation of existing data, preferences, fragments, and labels have been verified in a non-production SIS.

## Package layout

- Each package root has its own `plugin.xml` PowerSchool manifest.
- `IISD_Configuration/pagecataloging/iisdConfiguration.json` adds the district settings page under System Management customizations.
- `IISD_Configuration/web_root/admin/iisd_configuration/settings_staff_demographics.html` and `staff-settings.js` provide the district preference-backed configuration page.
- `IISD_Configuration/web_root/admin/iisd_configuration/staff-demographics-default-column-groups.json` seeds default field groups by faculty header text/row ID and member field/row IDs (including multiple row-ID suffixes for a field); it is loaded automatically on settings and faculty pages.
- `IISD_Configuration/web_root/admin/faculty/new.iisd_configuration.content.footer.txt` and `edit.iisd_configuration.content.footer.txt` load faculty settings, definitions, runtime, and styling; `IISD_Staff_Extensions/web_root/admin/faculty/new.iisd_staff_extensions.content.footer.txt` and `edit.iisd_staff_extensions.content.footer.txt` supply extension-field controls.
- `IISD_Configuration/web_root/admin/iisd_configuration/settings_student_demographics.html`, `student-settings.js`, and `student-demographics-default-column-groups.json` configure student demographics.
- `IISD_Configuration/web_root/admin/students/generaldemographics.iisd_configuration.content.footer.txt` and `scripts/student-edit.js` apply student settings and styling on general demographics; `IISD_Student_Extensions/web_root/admin/students/generaldemographics.iisd_student_extensions.content.footer.txt` supplies extension-field controls.
- `IISD_Configuration/web_root/admin/iisd_configuration/settings_student_edittransfer1.html`, `student-edittransfer1-definition.js`, and `web_root/admin/students/edittransfer1.iisd_configuration.content.footer.txt` configure and apply separate student transfer settings using the shared student scripts. `IISD_Student_Extensions/web_root/admin/students/edittransfer1.iisd_student_extensions.content.footer.txt` supplies its extension field. Graduation Date is available from the catalog but is not part of the supplied default configuration.
- `IISD_Configuration/web_root/admin/iisd_configuration/settings_student_emergency.html`, `student-emergency-definition.js`, and `web_root/admin/students/emergency.iisd_configuration.content.footer.txt` configure the student emergency page using its own preference. `IISD_Student_Extensions/web_root/admin/students/emergency.iisd_student_extensions.content.footer.txt` supplies Concussion Awareness with its `[Students.U_IISD_Students]Concussion_Awareness` binding; the database field must already exist.
- `IISD_Configuration/web_root/admin/iisd_configuration/scripts/settings-import-export.js` provides configuration import and export for all settings pages; shared staff and student scripts use their module definitions.
- Each configurable module has a `*-definition.js` containing its field catalog and release defaults, loaded by its settings and runtime scripts.
- `IISD_Student_Extensions/web_root/admin/students/district/home.iisd_student_extensions.content.footer.txt` applies the fixed ACT layout on the student district home page, independently of demographic settings.
- Each package's `MessageKeys/iisd_configuration.US_en.properties` supplies its own default English labels. Fragment MessageKeys follow `<plugin>.html.<folder_paths>_<area>.<pagename>.<fieldname>`; the main, staff, and student packages use the `iisd_configuration`, `iisd_staff_extensions`, and `iisd_student_extensions` prefixes, respectively. Derive the path from the package's `web_root`, joining folder levels with `_` and excluding the package root and `web_root` (for example, `iisd_student_extensions.html.admin_students_district.home.actwritinglabel`). Page-catalog titles remain separate and use their MessageKey alone; fragments use PowerSchool `~[text:key]` tokens. Add translated locale files alongside the relevant package as needed.
- `IISD_Staff_Extensions/user_schema_root/U_IISD_Teachers.xml` defines the IISD extension fields listed in the settings page catalog.
- `IISD_Student_Extensions/user_schema_root/U_IISD_Students.xml` declares the student School Email and Personal Email extension fields.
- `scripts/Package-IISD-Configuration.ps1` increments the selected plugin's patch version and creates a version-named install ZIP.

Edit `IISD_Configuration/web_root/admin/iisd_configuration/staff-demographics-default-column-groups.json` to configure deployment defaults. Run the packaging script with `-Project` to select a plugin, or omit the parameter for a multiple-choice prompt:

```powershell
.\scripts\Package-IISD-Configuration.ps1 -Project IISD_Configuration
.\scripts\Package-IISD-Configuration.ps1 -Project IISD_Staff_Extensions
.\scripts\Package-IISD-Configuration.ps1 -Project IISD_Student_Extensions
```

Each build increments only the selected project's `plugin.xml` patch version and creates `archives\<project>\<project>_v<version>.zip`, with package contents at the ZIP root. Existing ZIPs for that project in the repository root or directly in `archives\` are moved into its subfolder; the 10 most recently modified ZIPs are retained independently per project. Main-plugin builds synchronize configured cache-busting and documentation references, including script URLs in its page fragments. Those shared-script URLs follow the main plugin version, not the independent extension manifest versions. Extension packages no longer need to be rebuilt just to update runtime script URLs. Inspect these side effects before running the script. Install the ZIPs through Plugin Management only after verifying the upgrade path.

Run `.\tests\package-script.test.ps1` for packaging regression tests using temporary project copies.

## Architecture and recreation docs

- [Architecture](docs/architecture.md) describes project-wide components, deployment, and validation expectations.
- [Field mappings and runtime guidance](docs/field-mappings-and-runtime.md) describes project-wide mapping and persistence considerations.
- [Faculty demographics architecture](docs/faculty_demographics/architecture.md) describes faculty components, data flow, and configuration.
- [Faculty demographics field mappings and runtime contract](docs/faculty_demographics/field-mappings-and-runtime.md) documents the faculty preference shape and mapping behavior.
- [Student demographics architecture](docs/student_demographics/architecture.md) describes the student edit feature and its field mappings.
- [Student transfer architecture](docs/student_edittransfer1/architecture.md) describes the transfer-page configuration and runtime behavior.
- [Recreate IISD Configuration prompt](.github/skills/recreate_IISD_Configuration.md) is a VS Code workspace prompt that uses those docs to rebuild the plugin.

## Current behavior and extension boundary

Plugin JavaScript uses PowerSchool's provided RequireJS `jquery` module and `$j` alias wherever possible, including on the district settings page. Prefer `$j` for DOM selection, updates, values, and event handlers instead of global jQuery/`$` or native DOM APIs.

The settings page displays faculty fields with an access selection: Read/Write, Read-only, or Hidden. Hidden rows remain enabled and their values are submitted; hiding is not a security restriction. Reorder fields by dragging or by focusing a grabber and pressing Up/Down; there are no arrow buttons.

Column groups can match an existing `headerRow` by its exact visible text or ID, or create a new header row when configured to do so. The `headerRow` class is matched case-insensitively. Runtime-generated markup is limited to these explicitly requested group header rows; faculty field rows are still moved complete. The deployment defaults include an Ethnicity and Race group matched to the `Federal Ethnicity and Race` header. Reorder individual child rows inside a group; Ethnicity's Hispanic/Latino, Race, and Reporting Ethnicity rows can each be moved or removed independently, then re-added from the group's Add column list. Grouped fields are represented by the group in the main order instead of appearing individually. Each field has an independent access selection; the group row summarizes access as Mixed when members differ.

The settings page stores the standard field order, access settings, and additional field mapping metadata in a PowerSchool preference. Its order list includes standard fields and every saved additional mapping. Native faculty fields, teacher mappings, and extension mappings default to Read/Write; related-table mappings remain Read-only until a data binding is implemented. Department, Program, and Supervised By are always included as required extension mappings, including for previously saved preferences. Extension fields use server-rendered `[coreTable.extensionName]fieldname` references in both faculty page fragments; for example, Department is `[Users.U_IISD_Teachers]Department`. PowerSchool resolves these names before runtime; the extension name comes from the schema's `<extensionname>`, while each `dbTableName` is database metadata. Extension mappings default to joining by `DCID`. Title, Department, Program, and Supervised By use PowerSchool CodeSets; create the CodeTypes listed in the [field-mapping documentation](docs/faculty_demographics/field-mappings-and-runtime.md#codeset-backed-fields) and manage their values in PowerSchool. The single Ethnicity order item represents the entire ethnicity/race group on the faculty page: the Federal Ethnicity and Race header, Hispanic/Latino selection, race selection, and reporting ethnicity. The fragments use PowerSchool's RequireJS `jquery` module and `$j` document-ready callback, wait 500 ms using the jQuery effects queue, and order matching rows by ID, positioning each row after its predecessor with jQuery `.after()`. On the faculty edit page, row IDs and PowerSchool validation keys are used because the actual input `name` values can be generated IDs rather than database field names. Teacher mappings only locate existing PowerSchool-rendered controls and move their complete rows; they do not create missing controls or table cells. Extension rows are moved complete from hidden fragment tables; each source row has ID `iisdExtension_<lowercase extension name>_<lowercase field>`, and its server-rendered control names/IDs are retained. Legacy mappings that saved an extended-table `dbTableName` are normalized to the extension name when loaded. New group headers are generated as a separate, explicit exception. Add an ID-addressable complete row to both fragments for each extension schema field that should be available on the faculty forms.

Related-table mappings are stored but are not queried or written by the fragments. PowerSchool does not provide a safe generic form-post contract for arbitrary related tables, so a district-specific data binding must be added after the actual source table, relationship, write-back rules, and validation are known. Extension mappings use PowerSchool's standard read/write `[coreTable.extensionName]fieldname` notation; the scaffold does not issue arbitrary SQL. Teacher mappings only locate and reorder controls already rendered by PowerSchool; they do not synthesize missing controls or table cells.

Test the fragments in a non-production PowerSchool 25+ instance before deployment. Faculty page markup and accepted field names can vary by version and district customizations.

The student district home footer places ACT Writing beside LEP Exit Date, ACT Composite beside ESL Placement, and ACT Date on the following row. Hidden reference inputs use the same field bindings as the native controls so PowerSchool renders their names together. At runtime, the footer reads those generated names and removes the references before matching the native inputs, preventing duplicate reference values from being submitted. It moves the native Composite and Date cells before appending the server-rendered ACT Writing label/input cells, preserving the existing controls and saved values. This fixed layout requires four-cell native rows and is independent of the student demographics preference. Run `cscript //nologo tests\district-home.test.js` for reference lookup and DOM layout regression tests; verify rendering and saved ACT values in a non-production SIS.

The student edit page uses a separate `iisd_student_demographics_config` preference. School Email, Personal Email, and the six Ethnic Code mappings are included in fresh and reset configurations and can be removed from saved configurations. Student demographics has no CodeSets. Student group defaults and row IDs are defined in `student-demographics-default-column-groups.json`. Test ordering, access settings, and extension-field persistence on the student edit page in a non-production SIS; hiding and client-side read-only controls are not security restrictions.

The emergency page uses `iisd_student_emergency_config` and starts with the ten native rows. Concussion Awareness is available from the additional-field catalog but is not part of the supplied default configuration. If native rows are missing, duplicated, or in different table bodies, the runtime logs an error and does not change the form. Verify row layout, access settings, and Concussion Awareness selection and persistence in a non-production PowerSchool instance before deployment.

The teacher portal student demographics footer (`web_root/teachers/studentpages/demo.iisd_configuration.content.footer.txt`) finds a cell whose trimmed text is exactly `Home Phone` and moves the supplied Mobile Phone, School Email, and Personal Email display rows immediately after its row, in that order. It also independently matches the exact trimmed text `Home Room` and moves the supplied Student Web ID row immediately after that row, preserving its existing input binding. This fixed layout is independent of admin portal settings. If a target row is missing or ambiguous, or a required source row is missing, the footer logs a warning and skips that insertion without preventing the other insertion. Run `cscript //nologo tests\teacher-demo.test.js` for layout regression tests, then verify the rendered labels and values in a non-production teacher portal.

## License

This project is licensed under the MIT License. See the LICENSE file for details.
