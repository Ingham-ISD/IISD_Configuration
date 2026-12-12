---
name: recreate-iisd-configuration
description: "Recreate or rebuild the IISD Configuration PowerSchool plugin from its architecture and runtime documentation."
disable-model-invocation: true
argument-hint: "Optional change or target environment details"
---
Recreate the IISD Configuration PowerSchool plugins in the current workspace using the repository documentation as the specification:

- [Architecture](../../docs/architecture.md)
- [Field mappings and runtime guidance](../../docs/field-mappings-and-runtime.md)
- [Faculty demographics architecture](../../docs/faculty_demographics/architecture.md)
- [Faculty demographics field mappings and runtime contract](../../docs/faculty_demographics/field-mappings-and-runtime.md)
- [Student demographics architecture](../../docs/student_demographics/architecture.md)
- [Project README](../../README.md)

Treat those files as the source of truth for the current intended behavior. First inspect the workspace and reuse existing files/patterns where present. If rebuilding from an empty workspace, create the documented three-package layout and implement the manifests, page catalog entries, extension schemas, district settings pages and scripts, faculty create/edit footer fragments, student general demographics edit fragment, and their runtime scripts.

Requirements:

- Match the documented default field order, preference name and JSON shape, mapping sources, validation/normalization, and extension-field catalog.
- Show Column Groups before Faculty Field Order on the settings page.
- Render the settings field order as a table with a drag-grabber column, field label/name column, and a read-only toggle. Save per-field read-only keys in the preference and apply them to matching faculty-page controls without disabling form submission; keep metadata-only related-table mappings fixed read-only. Support drag-and-drop ordering and keyboard Up/Down reordering from the grabber, without arrow buttons.
- Add configurable column groups that can match an existing `headerRow` by exact visible text or row ID, or explicitly generate a new group header `<tr>` and `<td>` when configured to do so. Groups default to vertical and can instead use a horizontal wrapper with a label cell and inline-block field divs containing the original controls. Vertical groups move complete existing rows. Group members must disappear from the main field order, replaced by their group; support reordering individual member rows inside each group (including multiple rows belonging to one field), detaching/re-adding a specific row, and dissolving groups/membership back into the main order.
- Default extension-table mappings to join on `DCID` and expose extension fields as Read/Write through PowerSchool's `[coreTable.extensionName]fieldname` form notation (for example `[Users.U_IISD_Teachers]Department`), with settings able to make a field read-only. Use the schema's `<extensionname>` and each `<extendedTable coreTable="...">`; do not substitute `dbTableName` for the extension name.
- Implement the settings form so order and mapping changes serialize to the PowerSchool preference.
- On faculty create/edit pages, parse the saved configuration, locate only already-rendered teacher controls and server-rendered extension rows, and reorder matching fields as documented, including the complete ethnicity/race group. Move complete rows for vertical layouts; horizontal groups move their contents into divs without synthesizing controls. Generating a new group header is permitted only when explicitly selected in the group configuration.
- Resolve each configured column group on faculty pages by matching an existing server-rendered header row or generating the configured new header, then move the header with its member rows in the configured row-level `memberOrder`.
- Include `IISD_Configuration/web_root/admin/iisd_configuration/staff-demographics-default-column-groups.json` as a deployment-managed JSON file for default groups using either a header row ID or exact header text and ordered member entries. Each member uses a `fieldKey` and may include `rowIds` (exact IDs or ID suffixes) when explicit rows are required; without them, use the normal field lookup. The Ethnicity group explicitly targets the `TRFedEthnicity`, `TRRace`, and `TREthnicity` row ID suffixes. Load and merge deployed defaults automatically on settings and faculty pages, preserving saved choices and honoring disabled default IDs. Document the schema, example, stable group-ID behavior, and need to confirm row IDs against the target SIS markup.
- Keep related-table mappings metadata-only. Do not invent arbitrary SQL or a generic related-table write-back mechanism.
- Implement student demographics separately from faculty using its documented preference, fields, row IDs, and default groups. Include both student email extension fields automatically, support only the general demographics edit page, and do not add student CodeSets.
- Preserve PowerSchool page/permission conventions and use safe DOM/text APIs for configured labels. Validate identifiers before using them in form names or selectors.
- Keep each plugin ZIP rooted at its package's `plugin.xml` and package directories, without an extra enclosing directory. The main package has `pagecataloging/`; the extension packages have their respective `user_schema_root/`.
- Include `scripts/Package-IISD-Configuration.ps1` with a `-Project` parameter for the three plugin package roots and a multiple-choice prompt when omitted. Increment only the selected manifest's patch version, validate its package contents, create `archives/<project>/<project>_v<version>.zip`, migrate that project's prior root-level and flat archive ZIPs into its subfolder, and retain its 10 most recently modified ZIPs independently. Main-plugin builds synchronize script and default-JSON cache-busting versions, including shared-script URLs in both extensions; extension manifest versions remain independent.
- Update documentation if implementation details must intentionally differ. Do not silently relax the documented safety or persistence boundaries.

After implementation, inspect the complete resulting tree, validate JSON and XML syntax with available tools, run any relevant project checks, and report what was created, what was validated, and which behaviors still require verification in a non-production PowerSchool instance. Do not claim SIS integration or persistence has been tested unless it actually was.
