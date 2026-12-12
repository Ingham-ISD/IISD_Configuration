// Run with: node tests/faculty-defaults.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const root = path.join(__dirname, "..");
const base = path.join(root, "IISD_Configuration", "web_root", "admin", "iisd_configuration");
const read = file => fs.readFileSync(path.join(base, file), "utf8");
const expected = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "faculty-demographics-default.json"), "utf8"));
const groupDefaults = JSON.parse(read("staff-demographics-default-column-groups.json"));
const definitionSource = read("scripts/staff-demographics-definition.js");
const settings = read("scripts/staff-settings.js");
const runtime = read("scripts/staff-edit.js");
const plain = value => JSON.parse(JSON.stringify(value));

function extract(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert(start !== -1, `Missing ${name}`);
  const open = source.indexOf("{", start);
  let depth = 1, index = open + 1;
  while (depth && index < source.length) {
    if (source[index] === "{") depth++;
    if (source[index] === "}") depth--;
    index++;
  }
  assert.strictEqual(depth, 0, `Unclosed ${name}`);
  return source.slice(start, index);
}

const settingsContext = { window: {} };
vm.runInNewContext(definitionSource, settingsContext);
settingsContext.definition = settingsContext.window.IISDStaffPageDefinition;
settingsContext.defaults = settingsContext.definition.fields;
settingsContext.deployedColumnGroups = groupDefaults.groups;
vm.runInNewContext(["makeDefaultConfig", "readConfig", "getMappingOrderKey", "getGroupOrderKey",
  "getGroupById", "getGroupedFieldKeys", "mergeDeployedColumnGroups"]
  .map(name => extract(settings, name)).join("\n"), settingsContext);
settingsContext.$configField = { val() { return ""; } };
settingsContext.config = settingsContext.readConfig();
settingsContext.mergeDeployedColumnGroups(settingsContext.config);
assert.deepStrictEqual(plain(settingsContext.config), expected, "Settings install defaults must match the export");
assert(settings.includes("if (!hasSavedConfiguration) mergeDeployedColumnGroups(config)"));
let resetHandler;
let submitted = false;
settingsContext.$j = selector => {
  assert.strictEqual(selector, "#reset-config");
  return { on(event, handler) { assert.strictEqual(event, "click"); resetHandler = handler; } };
};
settingsContext.window.confirm = () => true;
settingsContext.releaseDefaultsLoaded = true;
settingsContext.renderColumnGroups = settingsContext.renderOrder = settingsContext.renderExtensionCatalog =
  settingsContext.persistToField = () => {};
settingsContext.$form = { trigger(event) { assert.strictEqual(event, "submit"); submitted = true; } };
settingsContext.config = { order: ["email_addr"], columnGroups: [], additionalFields: [],
  disabledDefaultGroups: [], readOnlyFields: ["email_addr"] };
const resetStart = settings.indexOf('$j("#reset-config").on("click", function () {');
const resetEnd = settings.indexOf("\n  });", resetStart);
assert(resetStart >= 0 && resetEnd > resetStart, "Reset handler must exist");
vm.runInNewContext(settings.slice(resetStart, resetEnd + "\n  });".length), settingsContext);
resetHandler();
assert(submitted, "Reset must submit the restored configuration");
assert.deepStrictEqual(plain(settingsContext.config), expected, "Reset defaults must match the export");

function runtimeConfig(savedValue) {
  const context = { window: {}, console, capture(value) { context.captured = plain(value); } };
  vm.runInNewContext(definitionSource, context);
  context.window.IISDRegistrations = { load($j, page, definition, mappings, done) { done([]); } };
  function $j(value) {
    if (typeof value === "function") { value(); return; }
    if (value === "body") return { delay() { return this; }, queue(callback) { callback(() => {}); } };
    if (value === "#iisd-faculty-edit-config") return { val() { return savedValue; } };
    throw new Error(`Unexpected selector: ${value}`);
  }
  $j.getJSON = () => ({
    done(callback) { callback(groupDefaults); return this; },
    fail() { return this; },
    always(callback) { callback(); return this; }
  });
  context.require = (modules, callback) => callback($j);
  const instrumented = runtime.replace("applyFacultyPageChanges();", "capture(config);")
    .replace("initializeAutocomplete();", "");
  assert.notStrictEqual(instrumented, runtime, "Runtime capture points must exist");
  vm.runInNewContext(instrumented, context);
  return context.captured;
}

assert.deepStrictEqual(runtimeConfig(""), expected, "An empty preference must apply the supplied faculty defaults");
assert.deepStrictEqual(runtimeConfig("   "), expected, "A whitespace-only preference must use the defaults");
groupDefaults.groups[0].layout = "horizontal";
settingsContext.config = settingsContext.makeDefaultConfig();
settingsContext.mergeDeployedColumnGroups(settingsContext.config);
assert.strictEqual(settingsContext.config.columnGroups[0].layout, "horizontal",
  "Settings must retain a deployed horizontal layout");
assert.strictEqual(runtimeConfig("").columnGroups[0].layout, "horizontal",
  "Runtime must retain a deployed horizontal layout");
delete groupDefaults.groups[0].layout;
const saved = { version: 1, order: ["email_addr", "Last_Name"], additionalFields: [],
  columnGroups: [], readOnlyFields: ["email_addr"] };
assert.deepStrictEqual(runtimeConfig(JSON.stringify(saved)), saved, "Existing saved layouts must not acquire defaults");
console.log("Faculty default configuration checks passed.");
