// Run with: cscript //nologo tests\access-settings.test.js
if (!Array.isArray) Array.isArray = function (value) {
  return Object.prototype.toString.call(value) === "[object Array]";
};
if (!Array.prototype.indexOf) Array.prototype.indexOf = function (value) {
  for (var i = 0; i < this.length; i++) if (this[i] === value) return i;
  return -1;
};
if (!Array.prototype.forEach) Array.prototype.forEach = function (callback) {
  for (var i = 0; i < this.length; i++) callback(this[i], i, this);
};
if (!Array.prototype.filter) Array.prototype.filter = function (callback) {
  var result = [];
  for (var i = 0; i < this.length; i++) if (callback(this[i], i, this)) result.push(this[i]);
  return result;
};
if (!Array.prototype.map) Array.prototype.map = function (callback) {
  var result = [];
  for (var i = 0; i < this.length; i++) result.push(callback(this[i], i, this));
  return result;
};
if (!Array.prototype.some) Array.prototype.some = function (callback) {
  for (var i = 0; i < this.length; i++) if (callback(this[i], i, this)) return true;
  return false;
};
if (!Array.prototype.every) Array.prototype.every = function (callback) {
  for (var i = 0; i < this.length; i++) if (!callback(this[i], i, this)) return false;
  return true;
};
if (!String.prototype.trim) String.prototype.trim = function () {
  return this.replace(/^\s+|\s+$/g, "");
};

var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
function source(path) {
  return fso.OpenTextFile(fso.BuildPath(root, path), 1).ReadAll();
}
var settings = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\staff-settings.js");
var runtime = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\staff-edit.js");
var window = {};
eval(source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\staff-demographics-definition.js"));
var definition = window.IISDStaffPageDefinition;
new Function(settings);
new Function(runtime);
function loadFunction(code, name) {
  var start = code.indexOf("function " + name + "(");
  if (start < 0) throw new Error("Missing function " + name);
  var open = code.indexOf("{", start);
  var depth = 1;
  var index = open + 1;
  while (depth && index < code.length) {
    if (code.charAt(index) === "{") depth++;
    if (code.charAt(index) === "}") depth--;
    index++;
  }
  if (depth) throw new Error("Unclosed function " + name);
  return code.substring(start, index);
}
eval(loadFunction(settings, "getGroupRowOrderKey"));
eval(loadFunction(settings, "getMappingOrderKey"));
eval(loadFunction(settings, "parseGroupRowOrderKey"));
eval(loadFunction(settings, "getFieldAccess"));
eval(loadFunction(settings, "createAccessSelect"));
eval(loadFunction(settings, "updateAccessSetting"));
eval(loadFunction(settings, "isSubmitButtonKey"));
eval(loadFunction(settings, "normalizeExtensionMappings"));
eval(loadFunction(settings, "readConfig"));
eval(loadFunction(runtime, "getGroupRowOrderEntry"));
eval(loadFunction(runtime, "applyFieldAccess"));
eval(loadFunction(runtime, "recordGroupHeaderVisibility"));
eval(loadFunction(runtime, "hideFullyHiddenGroupHeaders"));
eval(loadFunction(runtime, "getRowsForColumnGroup"));

var config = {
  readOnlyFields: [],
  hiddenFields: [],
  order: [],
  columnGroups: [{ memberOrder: [
    { fieldKey: "Ethnicity", rowId: "TRFedEthnicity" },
    { fieldKey: "Ethnicity", rowId: "TRRace" },
    { fieldKey: "Ethnicity", rowId: "TREthnicity" }
  ] }]
};
var status = "";
var persisted = 0;
var mockHeaders = {};
var $status = { text: function (value) { status = value; } };
function setStatus(message) { $status.text(message); }
function $j(value) {
  if (typeof value !== "string") return value;
  if (mockHeaders[value]) return mockHeaders[value];
  return {
    options: [],
    addClass: function () { return this; },
    attr: function () { return this; },
    prop: function () { return this; },
    val: function (newValue) { this.value = newValue; return this; },
    text: function (text) { this.label = text; return this; },
    append: function (option) { this.options.push(option); return this; }
  };
}
function getOrderableField(key) {
  return { label: key, fixedReadOnly: key === "fixed" };
}
function renderOrder() {}
function renderColumnGroups() {}
function persistToField() { persisted++; }
function styleFacultyGroup() {}
function select(key, value) {
  updateAccessSetting.call({
    attr: function () { return key; },
    val: function () { return value; }
  });
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
var race = "field-row:Ethnicity:TRRace";
var federal = "field-row:Ethnicity:TRFedEthnicity";
var reporting = "field-row:Ethnicity:TREthnicity";
var accessSelect = createAccessSelect({ key: race, label: "Race", access: "Hidden" });
assert(accessSelect.options.length === 3 && accessSelect.options[0].value === "Read/Write" &&
  accessSelect.options[1].value === "Read-only" && accessSelect.options[2].value === "Hidden" &&
  accessSelect.value === "Hidden", "Access selector must render the three choices and current value");
var defaults = [["Ethnicity", "Ethnicity"], ["email_addr", "Email"]];
var extensionFields = definition.extensionFields;
var saved;
var JSON = { parse: function () { return saved; } };
var $configField = { val: function () { return "saved"; } };
function validMapping() { return true; }
function validColumnGroup() { return true; }
function makeDefaultConfig() { throw new Error("Unexpected default configuration"); }
saved = { readOnlyFields: ["email_addr"], order: [], columnGroups: [], additionalFields: [] };
var normalized = readConfig();
assert(normalized.readOnlyFields[0] === "email_addr" && normalized.hiddenFields.length === 0,
  "Older read-only settings must survive loading");
var testDefaults = defaults;
defaults = definition.fields;
saved = { order: ["email_addr"], columnGroups: [], additionalFields: [],
  readOnlyFields: ["sif_stateprid"], hiddenFields: ["status"] };
normalized = readConfig();
assert(normalized.order[0] === "email_addr" &&
  normalized.order.length === 1 &&
  normalized.readOnlyFields[0] === "sif_stateprid" && normalized.hiddenFields[0] === "status",
  "Existing faculty configurations must retain their order and access without adding newly released fields");
defaults = testDefaults;
saved = { hiddenFields: [race, race, "field-row:Ethnicity:bad id", "unknown"],
  readOnlyFields: ["email_addr"], order: [], columnGroups: [], additionalFields: [] };
normalized = readConfig();
assert(normalized.hiddenFields.length === 1 && normalized.hiddenFields[0] === race &&
  normalized.readOnlyFields[0] === "email_addr", "Hidden keys must survive loading and invalid keys be rejected");
select(race, "Hidden");
assert(getFieldAccess(race, false) === "Hidden", "Selected row must be hidden");
assert(getFieldAccess(federal, false) === "Read/Write", "Other grouped rows must remain editable");
select(race, "Read-only");
assert(getFieldAccess(race, false) === "Read-only" && config.hiddenFields.length === 0,
  "Changing Hidden to Read-only must clear Hidden");
select(race, "Read/Write");
assert(getFieldAccess(race, false) === "Read/Write" && config.readOnlyFields.length === 0,
  "Changing to Read/Write must clear restrictions");
config.readOnlyFields = ["Ethnicity"];
select(race, "Hidden");
assert(getFieldAccess(race, false) === "Hidden" &&
  getFieldAccess(federal, false) === "Read-only" &&
  getFieldAccess(reporting, false) === "Read-only", "Legacy whole-field state must split by row");
config.hiddenFields = ["Ethnicity"];
config.readOnlyFields = [];
select(federal, "Read/Write");
assert(getFieldAccess(federal, false) === "Read/Write" &&
  getFieldAccess(race, false) === "Hidden", "Whole-field Hidden must split by row");
var count = persisted;
select("fixed", "Hidden");
assert(persisted === count, "Metadata-only mappings must stay fixed");

var rows = { TRRace: { hidden: false, disabled: false }, TRFedEthnicity: { hidden: false, disabled: false } };
var locked = [];
var memberFixtures = null;
function getMappingByOrderKey() { return null; }
function getRowsByFieldName(key, includeHeader, ids) {
  if (memberFixtures) return memberFixtures[key] || [];
  if (ids) return [{ hide: function () { rows[ids[0]].hidden = true; } }];
  return [{ hide: function () { rows.TRTheo = true; } }];
}
function setRowsReadOnly(found) { locked.push(found); }
var console = { warn: function (message) { throw new Error(message); } };
applyFieldAccess([race], true);
assert(rows.TRRace.hidden && !rows.TRRace.disabled && !rows.TRFedEthnicity.hidden,
  "Hidden must affect only the selected row without disabling controls");
applyFieldAccess([federal], false);
assert(locked.length === 1 && !rows.TRFedEthnicity.hidden, "Read-only must not hide the row");

var groupHeaderStates = [];
var horizontalHeaders = [];
function makeHeader(id) {
  var header = { 0: {}, length: 1, hidden: false,
    filter: function () { return this; },
    hide: function () { this.hidden = true; }
  };
  mockHeaders["#" + id] = header;
  return header;
}
function makeMember(display) {
  return { 0: {}, css: function () { return display; }, addClass: function () { return this; },
    find: function () { return { first: function () { return { css: function () {} }; },
      each: function () {} }; } };
}
function group(id, headerId, members) {
  return { groupId: id, label: id, headerMode: "existingId", headerRowId: headerId, members: members };
}
var hiddenHeader = makeHeader("hiddenHeader");
var partialHeader = makeHeader("partialHeader");
var emptyHeader = makeHeader("emptyHeader");
var sharedHeader = makeHeader("sharedHeader");
memberFixtures = {
  hidden1: [makeMember("none")],
  hidden2: [makeMember("none")],
  visible: [makeMember("table-row")]
};
getRowsForColumnGroup(group("all-hidden", "hiddenHeader", ["hidden1", "hidden2"]));
getRowsForColumnGroup(group("partial", "partialHeader", ["hidden1", "visible"]));
getRowsForColumnGroup(group("empty", "emptyHeader", []));
getRowsForColumnGroup(group("shared-hidden", "sharedHeader", ["hidden1"]));
getRowsForColumnGroup(group("shared-visible", "sharedHeader", ["visible"]));
hideFullyHiddenGroupHeaders();
assert(hiddenHeader.hidden, "A header must be hidden when all its member rows are hidden");
assert(!partialHeader.hidden, "A visible member must keep its header visible");
assert(!emptyHeader.hidden, "A group with no resolved members must keep its header");
assert(!sharedHeader.hidden, "A visible group must keep a shared header visible");
var horizontalHeader = makeHeader("horizontalHeader");
var sharedHorizontalHeader = makeHeader("sharedHorizontalHeader");
var horizontalRow = { 0: {}, length: 1 };
var $facultyTableBody = {};
window.IISDGroupLayout = { horizontal: function () { return horizontalRow; } };
var horizontal = group("horizontal", "horizontalHeader", ["visible"]);
horizontal.layout = "horizontal";
assert(getRowsForColumnGroup(horizontal)[0] === horizontalRow,
  "Horizontal groups must return their wrapper as the ordered row");
var sharedHorizontal = group("shared-horizontal", "sharedHorizontalHeader", ["visible"]);
sharedHorizontal.layout = "horizontal";
getRowsForColumnGroup(sharedHorizontal);
getRowsForColumnGroup(group("shared-vertical", "sharedHorizontalHeader", ["visible"]));
hideFullyHiddenGroupHeaders();
assert(horizontalHeader.hidden && !sharedHorizontalHeader.hidden,
  "Horizontal groups must hide only headers not used by a vertical group");
(function () {
  var rowIds = definition.rowIds, validationKeys = definition.validationKeys;
  eval(loadFunction(runtime, "getRowsByFieldName"));
  var activeControl, knownRow, homeSchoolDisplay;
  var JSON = { parse: function () { return { key: activeControl.validation }; } };
  function $j(selector) {
    if (selector === "#homeschool" && homeSchoolDisplay) return {
      closest: function () { return { 0: homeSchoolDisplay.row, length: 1 }; }
    };
    if (selector === activeControl) return {
      attr: function (name) {
        return name === "data-validation" ? activeControl.validation : activeControl[name];
      },
      closest: function () { return { 0: activeControl.row, length: 1 }; }
    };
    if (selector === "input, select, textarea") return {
      each: function (callback) { callback.call(activeControl); }
    };
    if (knownRow && selector === "#" + knownRow.id) return { 0: knownRow, length: 1 };
    return { length: 0, closest: function () { return this; } };
  }
  ["sif_stateprid", "homeschool", "status"].forEach(function (field) {
    activeControl = { name: field, row: {} };
    assert(getRowsByFieldName(field)[0][0] === activeControl.row,
      "Teacher field must resolve its existing named control: " + field);
    activeControl = { name: "generated-name", validation: "teachers." + field, row: {} };
    assert(getRowsByFieldName(field)[0][0] === activeControl.row,
      "Teacher field must resolve its generated control by validation key: " + field);
  });
  ["sif_stateprid", "status"].forEach(function (field) {
    knownRow = { id: field === "status" ? "editPageTRStatus" : "editPageTRSIF_StatePrId" };
    assert(getRowsByFieldName(field)[0][0] === knownRow,
      "Teacher field must prefer its known PowerSchool row: " + field);
  });
  homeSchoolDisplay = { row: { readOnly: true } };
  activeControl = { name: "unrelated", row: {} };
  assert(getRowsByFieldName("homeschool")[0][0] === homeSchoolDisplay.row &&
    homeSchoolDisplay.row.readOnly,
    "Home School must resolve its non-input display by ID without changing its read-only behavior");
})();
WScript.Echo("Access setting checks passed.");
