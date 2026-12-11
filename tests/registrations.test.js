// Run with: node tests/registrations.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const main = path.join(root, "IISD_Configuration", "web_root/admin/iisd_configuration");
const context = { window: {} };

for (const name of ["staff-demographics", "student-demographics", "student-edittransfer1", "student-emergency"]) {
  vm.runInNewContext(fs.readFileSync(path.join(main, "scripts", `${name}-definition.js`), "utf8"), context);
}

const registrations = {};
const ids = new Set();
for (const plugin of ["IISD_Staff_Extensions", "IISD_Student_Extensions"]) {
  const packageRoot = path.join(root, plugin, "web_root");
  const file = path.join(packageRoot, "admin/iisd_configuration/registrations", `registration_${plugin}.json`);
  const registration = JSON.parse(fs.readFileSync(file, "utf8"));
  registrations[plugin] = registration;
  assert.strictEqual(registration.version, 1);
  assert.strictEqual(registration.plugin, plugin);
  const rows = new Set();
  for (const field of registration.fields) {
    assert(!ids.has(field.id), `Duplicate field ID: ${field.id}`);
    ids.add(field.id);
    assert(field.label && field.field && field.coreTable && Object.keys(field.rows).length);
    if (field.source === "extension") assert(field.table && field.dbTableName);
    for (const [page, row] of Object.entries(field.rows)) {
      assert(registration.pages[page], `Missing page: ${page}`);
      assert(!rows.has(`${page}:${row}`), `Duplicate row: ${page}:${row}`);
      rows.add(`${page}:${row}`);
      const fragment = fs.readFileSync(path.join(packageRoot, registration.pages[page]), "utf8");
      assert(fragment.includes(`<tr id="${row}"`), `Missing row ${row} in ${page}`);
    }
  }
}

function assertCatalog(registration, fields, page) {
  for (const entry of fields) {
    const source = entry.source || "extension";
    const matches = registration.fields.filter(field => field.source === source &&
      field.field === entry.field && (source !== "extension" || field.table === entry.table) &&
      field.coreTable === entry.coreTable && field.rows[page]);
    assert.strictEqual(matches.length, 1, `Missing or duplicate catalog field ${page}:${entry.field}`);
    if (source === "extension") assert.strictEqual(matches[0].dbTableName, entry.dbTableName);
  }
}
assertCatalog(registrations.IISD_Staff_Extensions, context.window.IISDStaffPageDefinition.extensionFields, "staff-new");
assertCatalog(registrations.IISD_Staff_Extensions, context.window.IISDStaffPageDefinition.extensionFields, "staff-edit");
assertCatalog(registrations.IISD_Student_Extensions,
  context.window.IISDStudentDemographicsDefinition.studentFields, "student-demographics");
assertCatalog(registrations.IISD_Student_Extensions,
  context.window.IISDStudentDemographicsDefinition.extensionFields, "student-demographics");
assertCatalog(registrations.IISD_Student_Extensions,
  context.window.IISDTransferDefinition.extensionFields, "student-transfer");
assertCatalog(registrations.IISD_Student_Extensions,
  context.window.IISDEmergencyDefinition.studentFields, "student-emergency");
const index = JSON.parse(fs.readFileSync(path.join(main, "registrations/index.json"), "utf8"));
assert.deepStrictEqual(index.files, [
  "registration_IISD_Staff_Extensions.json", "registration_IISD_Student_Extensions.json"
]);
vm.runInNewContext(fs.readFileSync(path.join(main, "scripts/registrations.js"), "utf8"), context);
const manifests = index.files.map(filename => {
  const plugin = filename.slice("registration_".length, -".json".length);
  return { filename, data: registrations[plugin] };
});
for (const [page, definition] of [
  ["staff-edit", context.window.IISDStaffPageDefinition],
  ["student-demographics", context.window.IISDStudentDemographicsDefinition],
  ["student-transfer", context.window.IISDTransferDefinition],
  ["student-emergency", context.window.IISDEmergencyDefinition]
]) {
  definition.studentFields = definition.studentFields || [];
  const count = definition.studentFields.length + definition.extensionFields.length;
  const errors = context.window.IISDRegistrations.merge(manifests, page, definition, []);
  assert.strictEqual(errors.length, 0, `${page}: ${errors.join(" ")}`);
  assert.strictEqual(definition.studentFields.length + definition.extensionFields.length, count,
    `${page}: built-in fields should not be duplicated`);
}
console.log("Registration manifest checks passed.");
