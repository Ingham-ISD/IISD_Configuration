# Field mappings and runtime guidance

This document records project-wide considerations for PowerSchool field mappings. The implemented configuration shape, field sources, and runtime behavior are specific to each feature; see the [faculty demographics runtime contract](./faculty_demographics/field-mappings-and-runtime.md) and [student demographics architecture](./student_demographics/architecture.md). Do not assume faculty preferences, field selectors, or schema apply to student pages.

## Mapping and persistence

- Identify each field's source, relationship, validation, and supported read/write path before implementing it. A control appearing on a page does not prove that its value persists.
- PowerSchool extension form references use `[coreTable.extensionName]fieldname`: the extension name comes from the schema's `<extensionname>`, not the database table's `dbTableName`. Verify the schema and accepted binding in the target SIS.
- Do not invent arbitrary SQL or generic writes for related tables. Implement a binding only after the actual source, relationship, write-back rules, validation, and supported persistence path are established.
- Validate identifiers before using them in selectors or form names, and insert configured labels as text rather than HTML.
- Hidden or client-side read-only fields are not a security boundary. Confirm permissions and server-side enforcement separately.

## Validation

Test on a non-production instance with the target PowerSchool version and district customizations. Check both rendered and persisted values, permissions, validation, and behavior when a configured field or page element is missing. Update the relevant feature-specific documentation when mapping or runtime behavior changes.
