# IISD Faculty Edit architecture

## Purpose and current scope

IISD Faculty Edit is a PowerSchool SIS plugin package for configuring the order of fields on faculty create and edit pages. A district settings page saves the order and additional field-mapping metadata in the PowerSchool preference `iisd_staff_demographics_config`. Footer fragments on the faculty pages load that preference and run the shared browser script to add supported mapped controls and reorder matching form rows.

The plugin does not create database columns or CodeSets through the settings page, query arbitrary PowerSchool tables, or provide a generic write-back binding for related tables. Extension fields use PowerSchool's `[coreTable.extensionName]fieldname` form notation, taking `coreTable` from `<extendedTable>` and `extensionName` from `<extensionname>`; they are treated as read/write by default, with extension mappings defaulting to `DCID` as the join key. The extension schema declares a fixed set of IISD fields; verify its compatibility with the target SIS.

## Component map

| Path | Responsibility |
|---|---|
| `plugin.xml` | PowerSchool plugin manifest, display metadata, publisher, and automatic install/redeploy declaration. |
| `pagecataloging/iisdConfiguration.json` | Adds localized IISD Config Settings and Staff Demographics labels under System Management customizations. |
| `web_root/admin/iisd_configuration/settings_staff_demographics.html` | Settings UI, PowerSchool preference form, permissions gate, and references to its client script. |
| `web_root/admin/iisd_configuration/config-staff-demographics.js` | Defaults, mapping catalog, configuration validation/normalization, field-order controls, and form serialization. |
| `web_root/admin/iisd_configuration/default-column-groups-staff-demographics.json` | Deployment-managed default groups referencing faculty header-row IDs and member field/row IDs. |
| `web_root/admin/faculty/new.iisd_configuration.content.footer.txt` | Reads the saved preference, provides a hidden table of ID-addressable server-rendered extension rows and CodeSet options, and loads the shared field-ordering script on faculty creation. |
| `web_root/admin/faculty/edit.iisd_configuration.content.footer.txt` | Reads the saved preference, provides a hidden table of ID-addressable server-rendered extension rows and CodeSet options, and loads the shared field-ordering script on faculty editing. |
| `MessageKeys/iisd_configuration.US_en.properties` | Provides default English translations for page-catalog labels and extension-field labels. |
| `web_root/admin/iisd_configuration/staff-demographics-edit.js` | Locates supported faculty form rows by ID, moves complete server-resolved extension rows, enforces CodeSet/free-form settings, and orders rows with jQuery `.after()`. |
| `user_schema_root/U_IISD_Teachers.xml` | Declares the IISD extension tables and fields available in the settings-page catalog. |
| `scripts/Package-IISD-Configuration.ps1` | Increments the plugin patch version, synchronizes script cache versions, validates package contents, and manages the 10 most recent version-named ZIPs in `archives/`. |

## Runtime and configuration flow

1. A district administrator opens the cataloged settings page. The page is gated by PowerSchool's `MISCACCESS` page-modification check.
2. `config-staff-demographics.js` reads the hidden preference field and fetches `default-column-groups-staff-demographics.json`. An empty preference yields version 1 defaults; stored JSON is parsed, mapping/group identifiers and order entries are validated, duplicate/unknown entries are removed, and missing order entries are appended. Deployed groups absent from the preference are merged into the settings view and runtime.
3. Department, Program, and Supervised By are included as required extension mappings even when an existing preference predates them. The administrator can change their order, set individual field access, define a column group, add other mappings, or add one of the cataloged extension fields. Grouped columns disappear from the top-level order and are replaced by their group; each group's member order is stored separately. The script serializes `{ version, order, columnGroups, disabledDefaultGroups, readOnlyFields, hiddenFields, additionalFields }` to `[pref]iisd_staff_demographics_config` when the PowerSchool form is submitted.
4. The faculty create/edit footer exposes the preference in a hidden textarea and loads `staff-demographics-edit.js`.
5. The shared script waits 500 ms after DOM ready, reads the preference, ensures the required Department, Program, and Supervised By mappings exist, finds the faculty form table, moves supported ID-addressable extension rows out of the hidden template table, resolves each configured order entry (including groups) to one or more page rows, then uses the previous row's ID with jQuery `.after()` to position each next row.

All plugin JavaScript should use PowerSchool's provided RequireJS `jquery` module and its `$j` alias wherever possible, rather than global jQuery/`$` or native DOM APIs. Both the settings script and faculty-page script now load the module with `require(["jquery"], function ($j) { ... })` and use `$j` for selection, DOM updates, values, and event handlers. Native JavaScript remains appropriate for non-DOM operations such as JSON parsing and array/object processing.

The faculty fragments render extension labels with PowerSchool `~[text:iisd_configuration.extension.*]` MessageKeys. The `MessageKeys/iisd_configuration.US_en.properties` file provides the current English labels as defaults. Add a locale-specific properties file with the same keys to translate these labels for other PowerSchool languages.

The page catalog defines a versioned IISD Customizations submenu (`navIISDConfigSettings`) under `navSystemManagementCustomizations`, with Faculty Edit Settings (`iisd-config-settings-staff-demographics`) nested in its `children` list. Both catalog labels use MessageKeys from `MessageKeys/iisd_configuration.US_en.properties`. In `pagecataloging/iisdConfiguration.json`, each `title` contains the key alone (for example, `iisd_configuration.pagecataloging.settings`), without the `~[text:]` wrapper used to render MessageKeys in faculty-page fragments. The settings child points to `/admin/iisd_configuration/settings_staff_demographics.html`, with sort order `10` and district-level context `0`. The settings form stores its preference through `[pref]iisd_staff_demographics_config`, submits `ac=prim`, and uses the PowerSchool submit button. The two faculty footer fragments also perform small page-specific table styling adjustments before/after loading the shared script.

The manifest name is `IISD Configuration`, its description is `Configurable form field ordering (native and extension).`, and its current version is `26.12.103`. JavaScript, autocomplete CSS, and default-group JSON requests include matching `?v=26.12.103` query parameters to invalidate stale browser caches after deployment. Run `.\scripts\Package-IISD-Configuration.ps1` to increment the patch component and produce `archives\IISD_Configuration_v<version>.zip`; prior root-level plugin ZIPs are migrated into the archive, and only the 10 most recently modified ZIPs are retained. Inspect its side effects before running it. It marks automatic installation as required and enables automatic redeploy.

The settings UI presents Column Groups before Faculty Field Order. Each field has a Read/Write, Read-only, or Hidden access selection; grouped rows are configured independently and a group summarizes differing selections as Mixed. Hidden rows remain enabled and submit their values; hiding is not a security restriction. Metadata-only related-table mappings remain fixed read-only until a data binding exists. Rows can be reordered by dragging or by focusing a grabber and pressing the Up/Down arrow keys; there are no Up/Down buttons. The column-group editor accepts exact visible header text or a header row ID, or can explicitly generate a new group header row and cell. This generated markup is only for the group header; configured faculty fields are always moved as complete existing rows. Fields can belong to only one group. Grouped fields are hidden from the top-level ordering table and represented by their group; each group's member rows have their own order, including individual row entries for multi-row fields such as Ethnicity. Removing a member returns it to the main order, while removing a group dissolves it and returns its members to the main order. Deployed defaults are read from `default-column-groups-staff-demographics.json` on each settings/runtime load; defaults not already saved are merged automatically, and intentionally removed shipped defaults are recorded as disabled. The page also has a mapping editor, an additional-mappings table, and the extension-field catalog. Extension mappings default their join key to `DCID`, including mappings loaded from older saved configurations without a join key. Changes update the hidden preference textarea; the actual PowerSchool save happens when the administrator submits the form.

## Standard fields and page matching

The default order uses these stored keys and labels:

| Key | Label | Known row ID | Validation key |
|---|---|---|---|
| `Name` | Last, First name | `editPageTRName` | `teachers.last_name` |
| `preferredname` | Preferred name | `editPageTRPreferredName` | `teachers.preferredname` |
| `email_addr` | Email address | `editPageTREmail_Addr` | `teachers.email_addr` |
| `title` | Title | `editPageTRTitle` | `teachers.title` |
| `gender` | Gender | `editPageTRGender` | `teachers.gender` |
| `Ethnicity` | Ethnicity and Race (Ethnicity, Race, Reporting Ethnicity) | Group selectors | `teachers.ethnicity` |
| `teachernumber` | Teacher number | `editPageTRTeacherNumber` | `teachers.teachernumber` |
| `stateprid` | StatePrId | `editPageTRSIF_StatePrId` | `teachers.sif_stateprid` |
| `homeroom` | Homeroom | `editPageTRHomeroom` | `teachers.homeroom` |
| `HomeSchool` | Home School | Group selectors | `teachers.homeschoolid` |
| `lunch_id` | Lunch ID | `editPageTRLunchId` | `teachers.lunch_id` |
| `home_phone` | Home phone | `editPageTRHome_Phone` | `teachers.home_phone` |
| `school_phone` | School phone | `editPageTRSchool_Phone` | `teachers.school_phone` |
| `street` | Street | `editPageTRStreet` | `teachers.street` |
| `city` | City / state / ZIP | `editPageTRCity` | `teachers.city` |
| `ssn` | Social Security number | `editPageTRSSN` | `teachers.ssn` |
| `dob` | Date of birth | `editPageTRDOB` | `teachers.dob` |
| `StaffStatus` | Staff type | `editPageTRStaffStatus` | `teachers.staffstatus` |
| `Status` | Status | `editPageTRStatus` | `teachers.status` |

The one `Ethnicity` order item moves the Federal Ethnicity and Race header, Ethnicity selection, race selection, and reporting ethnicity together where those rows are found. Row IDs are preferred for standard fields; the script also uses form control names/IDs and PowerSchool validation metadata as fallbacks. This fallback is important on edit pages where input names may be generated identifiers.

The default `group-ethnicity` entry in `default-column-groups-staff-demographics.json` groups Ethnicity beneath the exact `Federal Ethnicity and Race` header and explicitly selects child rows whose IDs are `TRFedEthnicity`, `TRRace`, and `TREthnicity`. The normal Ethnicity lookup also recognizes `#ethnicitySelect` as a fallback.

Only rows found by the page-specific selectors are reordered. Default groups in `default-column-groups-staff-demographics.json` target the configured header and member row IDs directly. Manually created group headers can match normalized visible text of rows with the `headerRow` class exactly, use a configured header row ID, or create a header row with the `headerrow` class and the configured label. The class match is case-insensitive; the visible text match remains case-sensitive. A grouped `Ethnicity` field moves its ethnicity/race rows without bringing its original header, allowing the selected group header to represent it. Group headers and member rows are reordered together, subject to the existing common-table-body rule. The implementation uses a 500 ms delay to accommodate page rendering and logs parse, lookup, and match issues to the browser console. PowerSchool markup and field names may change across versions or district customizations.

Grouped headers and visible member rows share a light-gray box with 2px outer borders and 1px internal borders. The same styling applies to header-based Michigan rows after Staff Status.

### Deployment-managed default groups

Edit `web_root/admin/iisd_configuration/default-column-groups-staff-demographics.json` before packaging to seed groups automatically on the settings page and faculty pages. Each group requires a stable `groupId`, visible `label`, and ordered members. A group can target a header by `headerRowId` (`headerMode: "existingId"`) or match an existing header by exact visible text (`headerMode: "existing"`). Each member references a field already known to the order UI by `fieldKey`; include `rowId` when the field needs an explicit target row:

```json
{
  "version": 1,
  "groups": [
    {
      "groupId": "group-contact",
      "label": "Contact Information",
      "headerMode": "existingId",
      "headerRowId": "editPageTRContactHeader",
      "members": [
        { "fieldKey": "email_addr", "rowIds": ["editPageTREmail_Addr"] },
        { "fieldKey": "Ethnicity", "rowIds": ["TRFedEthnicity", "TRRace", "TREthnicity"] }
      ]
    }
  ]
}
```

Use the exact field keys in the standard fields table or `mapping:<orderId>` for an additional field mapping. `rowIds` is an ordered array of exact IDs or ID suffixes, each validated as a safe HTML identifier. A member without `rowIds` uses the normal field-row lookup. Deployed groups are added when their group ID is not already in the saved preference; existing saved group settings are preserved. Removing a deployed group in settings disables that deployed group ID for that preference. Change the group ID when intentionally introducing a new default after a prior ID was disabled. The packaging script validates this file as JSON and includes it in the install ZIP.

## Extension schema

`user_schema_root/U_IISD_Teachers.xml` declares:

| Schema extension name | `dbTableName` | Core table | Alternate core table | Fields |
|---|---|---|---|---|
| `U_IISD_Teachers` | `U_IISD_SchoolStaff` | `SchoolStaff` | `Teachers` | `Supervised_By` (String, 40) |
| `U_IISD_Teachers` | `U_IISD_Users` | `Users` | `Teachers` | `Program` (String, 50), `Department` (String, 50), `SMARTID` (String, 50), `Work_Location_Secondary` (String, 40), `Work_Location_Primary` (String, 50), `mobile_carrier` (String, 250), `mobile_phone` (String, 12) |

PowerSchool form references use `[coreTable.extensionName]fieldname`, not `[coreTable.dbTableName]fieldname`. For example, Department is `[Users.U_IISD_Teachers]Department`, and Supervised By is `[SchoolStaff.U_IISD_Teachers]Supervised_By`. The settings catalog stores the extension name (`U_IISD_Teachers`) as the mapping table; it retains each `dbTableName` only as schema metadata. Legacy saved mappings that use `U_IISD_Users` or `U_IISD_SchoolStaff` are normalized to the extension name when loaded.

The schema's extension name is `U_IISD_Teachers`, matching the filename `U_IISD_Teachers.xml`; preserve the existing declaration unless intentionally changing and validating the schema identity.

## Packaging and deployment

The PowerSchool installation ZIP must contain `plugin.xml`, `pagecataloging/`, `user_schema_root/`, and `web_root/` at the archive root; do not put those entries under an extra project directory. Install the ZIP through PowerSchool Plugin Management. The checked-in `IISD_Configuration_v<version>.zip` is a package artifact and should be regenerated after source changes.

The plugin manifest currently declares version `26.12.103`. The README recommends validation on a non-production PowerSchool 25+ instance. Confirm page cataloging, permissions, create/edit markup, accepted field names, and persistence behavior in the target environment before production deployment.

## Validation expectations

There is no automated test/build configuration in the project tree. At minimum, before release:

- Parse `pagecataloging/iisdConfiguration.json` and the extension XML.
- Check both faculty footer fragments load the same preference and script.
- Exercise settings defaults, invalid/legacy JSON normalization, mapping add/remove, reordering, and save behavior.
- In a non-production SIS, confirm standard row order on both create and edit pages, including the complete ethnicity/race group.
- Confirm each mapped teacher field and extension field is accepted and actually persists as intended. Do not treat an input appearing on the page as proof of persistence.
- Verify related-table mappings remain metadata-only unless a specifically designed, reviewed data binding is implemented.
