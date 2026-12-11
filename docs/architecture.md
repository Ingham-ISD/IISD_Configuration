# IISD Configuration architecture

## Purpose and scope

IISD Configuration is a set of PowerSchool SIS plugins for configurable form field ordering. See the [faculty demographics architecture](./faculty_demographics/architecture.md), [student demographics architecture](./student_demographics/architecture.md), and [student transfer architecture](./student_edittransfer1/architecture.md) for their separate page, data, and persistence contracts.

The plugin does not create database columns or CodeSets through the settings page, query arbitrary PowerSchool tables, or provide a generic write-back binding for related tables. Extension fields use PowerSchool's `[coreTable.extensionName]fieldname` form notation, taking `coreTable` from `<extendedTable>` and `extensionName` from `<extensionname>`; they are treated as read/write by default, with extension mappings defaulting to `DCID` as the join key. The extension schema declares a fixed set of IISD fields; verify its compatibility with the target SIS.

## Package components

| Path | Responsibility |
|---|---|
| `IISD_Configuration/` | Main plugin manifest, settings, catalogs, and shared runtime scripts. |
| `IISD_Staff_Extensions/` | Faculty plugin manifest, schema, MessageKeys, and page fragments. |
| `IISD_Student_Extensions/` | Student plugin manifest, schema, MessageKeys, and page fragments. |
| `IISD_Configuration/pagecataloging/iisdConfiguration.json` | Adds the IISD settings navigation under System Management customizations. Page titles use MessageKeys without the `~[text:]` wrapper. |
| `scripts/Package-IISD-Configuration.ps1` | Increments the plugin patch version, synchronizes configured cache and documentation version references, validates package contents, and manages versioned ZIPs. |

Use PowerSchool's RequireJS `jquery` module and its `$j` alias for DOM selection, updates, values, and event handlers wherever possible. Native JavaScript remains appropriate for data processing and browser APIs without an equivalent jQuery purpose.

## Runtime and configuration flow

Within `web_root/admin/iisd_configuration`, settings pages retain the `settings_<module>.html` naming convention and JavaScript files reside in `scripts/`. JavaScript and default-group files use `<scope>-<purpose>`: module-specific files include the module name, while `student-settings.js`, `student-edit.js`, `staff-settings.js`, and `staff-edit.js` contain the shared settings and runtime logic. `settings-import-export.js` provides configuration import and export for all settings pages. Each configurable module has a `<module>-definition.js` containing its fields and release defaults; settings and page runtime scripts load the appropriate definition before use.

Staff pages load their module definition as `window.IISDStaffPageDefinition` before the shared staff script. It supplies the field catalog, default configuration, default-group JSON filename, row selectors, and form-table lookup; an optional normalization function handles legacy mappings. The existing staff logic also contains demographics-specific behavior such as ethnicity rows and CodeSet controls, so verify and adapt those behaviors when adding a different staff page.

Page fragments render extension labels using PowerSchool MessageKeys. Each package has its own `MessageKeys/iisd_configuration.US_en.properties` with disjoint English keys. Verify same-named MessageKeys files merge correctly on the target SIS. Add locale-specific properties files to the corresponding packages.

All plugin JavaScript should use PowerSchool's provided RequireJS `jquery` module and its `$j` alias wherever possible, rather than global jQuery/`$` or native DOM APIs. Both the settings script and studentdemographics-page script now load the module with `require(["jquery"], function ($j) { ... })` and use `$j` for selection, DOM updates, values, and event handlers. Native JavaScript remains appropriate for non-DOM operations such as JSON parsing and array/object processing.

The manifest name is `IISD Configuration`, its description is `Configurable form field ordering (native and extension).`, and its current version is `26.12.141`. JavaScript, autocomplete CSS, and default-group JSON requests include matching `?v=26.12.141` query parameters to invalidate stale browser caches after deployment. Run `.\scripts\Package-IISD-Configuration.ps1` to increment the patch component and produce `archives\IISD_Configuration_v<version>.zip`; prior root-level plugin ZIPs are migrated into the archive, and only the 10 most recently modified ZIPs are retained. Inspect its side effects before running it. It marks automatic installation as required and enables automatic redeploy.

## Packaging and deployment

Run `.\scripts\Package-IISD-Configuration.ps1` to increment the patch version and create `archives\IISD_Configuration_v<version>.zip`. The script synchronizes configured cache-busting and documentation references, moves prior root-level IISD Configuration ZIPs into `archives\`, and retains the 10 most recently modified ZIPs there. Inspect its side effects before running it.

The main ZIP has `plugin.xml`, `pagecataloging/`, `web_root/`, and `MessageKeys/` at its root. The staff and student ZIPs each have `plugin.xml`, `user_schema_root/`, `web_root/`, and `MessageKeys/` at their root. See the [README](../README.md) for packaging, indexed registration, fragment requirements, and migration precautions. Extension fragments load the main runtime; registration files extend the settings catalogs but do not load fragments or create controls.

## Validation and extension guidance

- Parse changed JSON and XML and run relevant automated tests.
- Open `tests/config-transfer.test.html` in a browser to exercise configuration JSON transfers.
- Verify page cataloging, permissions, markup, form submission, and persisted values in the target PowerSchool version and district configuration.
- Keep schema declarations, settings catalogs, validation, and rendered controls consistent.
- Treat hidden or client-side read-only controls as presentation behavior, not security restrictions.
- Update project-wide and area-specific documentation when their respective contracts change.

See the [project-wide mapping guidance](./field-mappings-and-runtime.md) and the [faculty runtime contract](./faculty_demographics/field-mappings-and-runtime.md).
