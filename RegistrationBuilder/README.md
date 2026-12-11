# Registration Builder

Generate a registration from a PowerSchool plugin folder:

```powershell
.\RegistrationBuilder\New-IISDRegistration.ps1 -PluginPath C:\Plugins\MyPlugin
```

The folder must contain `plugin.xml`, `user_schema_root`, and `web_root`. By default the script creates `web_root/admin/iisd_configuration/registrations/registration_<plugin_name>.json` within that plugin. Spaces in the manifest name become underscores; use `-PluginName` to provide a stable name containing only letters, numbers, underscores, and hyphens. The name determines field IDs and the filename, so keep it stable across releases.

Use `-OutputDirectory` to write elsewhere for review. Existing files are never replaced unless `-Force` is specified; review existing registrations before using it. The script does not change the main plugin's registration index or load fragments.

The builder reads extension fields and their comments from the plugin's schema XML and finds matching `[coreTable.extensionName]field` control names inside complete `<tr>` elements in supported faculty and student page fragments. It registers only fields with the runtime's `iisdExtension_<lowercase extension name>_<lowercase field>` row ID. Faculty fields must have matching rows on both create and edit pages. It supports one fragment per configurable page and stops if registrations would be ambiguous. It warns about schema fields without compatible rows and extension bindings not declared by this plugin; student-source mappings, fragments supplied by other plugins, dynamic controls, and unsupported pages must be reviewed and registered separately.

Labels come from schema field comments, or field names when comments are empty; underscores become spaces. Review labels, field bindings, fragment locations, and generated IDs before deployment. The builder does not generate optional faculty or student `codeSets` metadata; preserve or add it manually as described in the [main README](../README.md) when regenerating a registration. The JSON is metadata only: it does not install a schema or include a fragment. Add its filename to `IISD_Configuration/web_root/admin/iisd_configuration/registrations/index.json`, deploy the provider and main plugin, and verify rendering and saved values in a non-production PowerSchool instance.

## Versions

The JSON `version` is the integer **registration format version**, currently `1`; the settings loader requires version 1. Change it only when the format contract changes, and update the loader and compatibility tests at the same time. Existing version 1 registrations without generator metadata remain valid.

The JSON `generatorVersion` is the builder's semantic version, currently `1.0.0`. Increase the script's `$generatorVersion` for every change to generation behavior or output: patch for fixes, minor for backward-compatible additions, major for incompatible generation changes. Update tests and this document with each increment. The generator version is independent of the plugin version and the registration format version; generating a file again with unchanged input and builder version does not increment it.

Run `pwsh -NoProfile -File RegistrationBuilder/RegistrationBuilder.test.ps1` to exercise generation and failure cases.
