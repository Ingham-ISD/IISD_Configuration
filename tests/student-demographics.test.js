// Run with: cscript //nologo tests\student-demographics.test.js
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
if (!Array.prototype.find) Array.prototype.find = function (callback) {
  for (var i = 0; i < this.length; i++) if (callback(this[i], i, this)) return this[i];
};
if (!Object.keys) Object.keys = function (value) {
  var keys = [];
  for (var key in value) if (Object.prototype.hasOwnProperty.call(value, key)) keys.push(key);
  return keys;
};
if (!String.prototype.trim) String.prototype.trim = function () {
  return this.replace(/^\s+|\s+$/g, "");
};

var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
function source(path) {
  return fso.OpenTextFile(fso.BuildPath(root, path), 1).ReadAll();
}
function assert(value, message) { if (!value) throw new Error(message); }
function loadFunction(code, name) {
  var start = code.indexOf("function " + name + "(");
  if (start < 0) throw new Error("Missing function " + name);
  var open = code.indexOf("{", start), depth = 1, index = open + 1;
  while (depth && index < code.length) {
    if (code.charAt(index) === "{") depth++;
    if (code.charAt(index) === "}") depth--;
    index++;
  }
  if (depth) throw new Error("Unclosed function " + name);
  return code.substring(start, index);
}

var settings = source("web_root\\admin\\iisd_configuration\\config-student-demographics.js");
var runtime = source("web_root\\admin\\iisd_configuration\\student-demographics-edit.js");
new Function(settings);
new Function(runtime);
eval(settings.substring(settings.indexOf("var defaults = ["), settings.indexOf("// Exit when this shared script")));
eval(loadFunction(settings, "getMappingOrderKey"));
eval(loadFunction(settings, "makeDefaultConfig"));
eval(loadFunction(settings, "ensureRequiredExtensionMappings"));
eval(loadFunction(settings, "ensureLegalNameInOrder"));
eval(loadFunction(runtime, "ensureLegalNameInOrder").replace("function ensureLegalNameInOrder(", "function ensureRuntimeLegalNameInOrder("));
eval(loadFunction(settings, "validMapping"));
eval(loadFunction(settings, "validColumnGroup"));
eval(loadFunction(settings, "parseGroupRowOrderKey"));
eval(loadFunction(settings, "getGroupOrderKey"));
eval(loadFunction(settings, "normalizeGroupMemberOrder"));
eval(loadFunction(settings, "readConfig"));
eval(loadFunction(settings, "getGroupById"));
eval(loadFunction(settings, "getGroupedFieldKeys"));
eval(loadFunction(settings, "mergeDeployedColumnGroups"));
eval(loadFunction(settings, "getFieldAccess"));
eval(loadFunction(settings, "getOrderableFields"));
eval(loadFunction(runtime, "applyDeployedColumnGroups"));

var config = makeDefaultConfig();
assert(config.order[0] === "Name" && config.order[1] === "LegalName" && config.order[16] === "OldGuardianship",
  "Default order must use the documented student fields");
assert(config.additionalFields.length === 2 &&
  config.additionalFields[0].field === "School_Email" &&
  config.additionalFields[1].field === "Personal_Email" &&
  config.order.indexOf("mapping:mapping-iisd-school-email") !== -1 &&
  config.order.indexOf("mapping:mapping-iisd-personal-email") !== -1,
  "Both student extension fields must be included in the initial order");
var savedMappings = [{
  source: "extension", table: "u_iisd_students", field: "school_email", orderId: "custom-school"
}];
ensureRequiredExtensionMappings(savedMappings);
assert(savedMappings.length === 2 && savedMappings[0].orderId === "custom-school" &&
  savedMappings[1].field === "Personal_Email", "Required mappings must not duplicate existing fields");

var saved = {
  order: ["dob", "Name", "mapping:mapping-custom-school"],
  hiddenFields: ["dob"],
  additionalFields: [{
    label: "School Email", source: "extension", table: "u_iisd_students",
    field: "school_email", orderId: "mapping-custom-school", writeBack: ""
  }]
};
var JSON = { parse: function () { return saved; } };
var $configField = { val: function () { return "saved"; } };
var status = "";
var $status = { text: function (value) { status = value; } };
var restored = readConfig();
assert(restored.order[0] === "dob" && restored.order[1] === "Name" &&
  restored.order[2] === "LegalName" &&
  restored.hiddenFields[0] === "dob" && restored.additionalFields.length === 2 &&
  restored.additionalFields[0].orderId === "mapping-custom-school" &&
  restored.additionalFields[0].coreTable === "Students" &&
  restored.additionalFields[0].joinKey === "DCID",
  "Saved student order, access and existing extension mapping must survive normalization: " + status +
    " order=" + restored.order.join(",") + " mappings=" + restored.additionalFields.length);
saved = { order: ["LegalName", "dob", "Name"], hiddenFields: ["LegalName"] };
restored = readConfig();
config = restored;
var legalField = getOrderableFields().filter(function (field) { return field.key === "LegalName"; })[0];
assert(restored.order[0] === "LegalName" && restored.order[1] === "dob" &&
  legalField && legalField.access === "Hidden",
  "Customer-selected Legal Name order and access must be retained and exposed in settings");
var migrations = [ensureLegalNameInOrder, ensureRuntimeLegalNameInOrder];
migrations.forEach(function (migrate) {
  var oldOrder = ["dob", "Name", "gender"];
  migrate(oldOrder, []);
  assert(oldOrder.join(",") === "dob,Name,LegalName,gender",
    "Existing preferences must insert Legal Name after Name");
  var movedOrder = ["LegalName", "dob", "Name"];
  migrate(movedOrder, []);
  assert(movedOrder.join(",") === "LegalName,dob,Name",
    "A customer-selected Legal Name position must not be changed");
  var groupedOrder = ["dob", "group:group-name", "gender"];
  migrate(groupedOrder, [{ groupId: "group-name", members: ["Name"] }]);
  assert(groupedOrder.join(",") === "dob,group:group-name,LegalName,gender",
    "A grouped Name must anchor the new Legal Name field");
  var legalGroupOrder = ["group:group-legal", "Name"];
  migrate(legalGroupOrder, [{ groupId: "group-legal", members: ["LegalName"] }]);
  assert(legalGroupOrder.join(",") === "group:group-legal,Name",
    "Grouped Legal Name must not be duplicated in the top-level order");
  var detachedOrder = ["field-row:LegalName:legalRow", "Name"];
  migrate(detachedOrder, []);
  assert(detachedOrder.join(",") === "field-row:LegalName:legalRow,Name",
    "Detached Legal Name rows must not be duplicated");
});
saved = null;
readConfig();
assert(status.indexOf("could not be read") !== -1, "Invalid preferences must be reported");

var groupsText = source("web_root\\admin\\iisd_configuration\\default-column-groups-student-demographics.json");
var groups = eval("(" + groupsText + ")");
eval(loadFunction(settings, "getGroupRowLabel"));
function getFieldLabel(key) { return key; }
groups.groups.forEach(function (group) {
  group.members.forEach(function (member) {
    (member.rowIds || []).forEach(function (rowId) {
      var label = getGroupRowLabel({ fieldKey: member.fieldKey, rowId: rowId });
      assert(label && label.indexOf(rowId) === -1,
        "Default group row must have a readable label: " + rowId);
    });
  });
});
assert(getGroupRowLabel({ fieldKey: "PhoneNumbers", rowId: "unknownRow" }) === "PhoneNumbers (unknownRow)",
  "Unknown group rows must retain the field-and-row fallback");
var console = { warn: function (message) { throw new Error(message); } };
config = makeDefaultConfig();
applyDeployedColumnGroups(groups);
assert(config.columnGroups.length === 5 && config.order.indexOf("HomeAddress") === -1 &&
  config.order.indexOf("group:group-homeaddress") === 2,
  "Default groups must replace their fields at the existing order position");
var guardian = config.columnGroups.find(function (group) { return group.groupId === "group-oldguardianship"; });
assert(guardian.headerMode === "new" && guardian.memberOrder.length === 10 &&
  guardian.memberOrder[9].rowId === "generalDemoPageTRGuardianEmail",
  "Guardianship must create a header and retain all ten independently ordered rows");
guardian.members = [];
guardian.memberOrder = [];
guardian.memberRowIds = {};
config.order.push("field-row:OldGuardianship:generalDemoPageTRGuardianEmail");
applyDeployedColumnGroups(groups);
assert(guardian.members.length === 0 && guardian.memberOrder.length === 0,
  "Runtime must not restore members deliberately removed from a saved group");
var deployedColumnGroups = groups.groups;
mergeDeployedColumnGroups(config);
assert(guardian.members.length === 0 && guardian.memberOrder.length === 0,
  "Settings must not restore members deliberately removed from a saved group");
config = makeDefaultConfig();
config.disabledDefaultGroups = ["group-homeaddress"];
applyDeployedColumnGroups(groups);
assert(config.columnGroups.length === 4 && config.order.indexOf("HomeAddress") !== -1,
  "Disabled defaults must not be reintroduced");

eval(runtime.substring(runtime.indexOf("var rowIds = {"), runtime.indexOf("var mappings = Array.isArray")));
eval(loadFunction(runtime, "getRowsByFieldName"));
function getMappingByOrderKey(key) {
  return key === "mapping:existing" ? { orderId: "existing" } : null;
}
function getMappingRowId(mapping) { return "iisd-field-" + mapping.orderId; }
var mappingRows = {};
function isHeaderRow() { return true; }
var elements = {};
function row(id, text) { return { id: id, text: text || "" }; }
function wrapped(nodes) {
  return {
    0: nodes[0], length: nodes.length,
    each: function (callback) { for (var i = 0; i < nodes.length; i++) callback.call(nodes[i], i); return this; },
    filter: function (predicate) {
      if (typeof predicate !== "function") return this;
      return wrapped(nodes.filter(function (node, i) { return predicate.call(node, i); }));
    },
    closest: function () { return nodes.length && nodes[0].row ? wrapped([nodes[0].row]) : this; },
    text: function () { return nodes.length ? nodes[0].text : ""; },
    attr: function (name) { return nodes.length ? nodes[0][name] : undefined; }
  };
}
function $j(value) {
  if (typeof value !== "string") return wrapped(value ? [value] : []);
  if (value === "tr") return wrapped([elements.header]);
  if (value.charAt(0) === "#") return wrapped(elements[value.substring(1)] ? [elements[value.substring(1)]] : []);
  return wrapped([]);
}
elements.header = row("header", "Phone Numbers");
elements.generalDemoPageTRHomePhone = row("home");
elements.generalDemoPageTRMobilePhone = row("mobile");
elements.phoneNumbersSelect = elements.generalDemoPageTRHomePhone;
var found = getRowsByFieldName("PhoneNumbers");
assert(found.length === 3 && found[0][0] === elements.header &&
  found[1][0] === elements.generalDemoPageTRHomePhone && found[2][0] === elements.generalDemoPageTRMobilePhone,
  "Phone numbers must include the header and both rows without duplicating the fallback row");
found = getRowsByFieldName("PhoneNumbers", false);
assert(found.length === 2 && found[0][0] === elements.generalDemoPageTRHomePhone,
  "Grouped phone rows must omit the existing header");
mappingRows.existing = wrapped([elements.generalDemoPageTRHomePhone]);
found = getRowsByFieldName("mapping:existing");
assert(found.length === 1 && found[0][0] === elements.generalDemoPageTRHomePhone &&
  elements.generalDemoPageTRHomePhone.id === "home", "Mapped native rows must retain their PowerSchool IDs");
var legalNameRow = row();
elements.legalLastName = { row: legalNameRow };
found = getRowsByFieldName("LegalName");
assert(found.length === 1 && found[0][0] === legalNameRow && !legalNameRow.id,
  "Legal Name must resolve its ID-less row through the existing field lookup");
delete elements.legalLastName;
assert(getRowsByFieldName("LegalName").length === 0, "A missing optional Legal Name field must be skipped");

eval(loadFunction(runtime, "getGroupRowOrderEntry"));
eval(loadFunction(runtime, "applyFieldAccess"));
var hiddenRow = { hidden: false, disabled: false };
getRowsByFieldName = function (key, includeHeader, ids) {
  return ids && ids[0] === "generalDemoPageTRHomePhone"
    ? [{ hide: function () { hiddenRow.hidden = true; } }] : [];
};
function setRowsReadOnly() { throw new Error("Unexpected read-only operation"); }
applyFieldAccess(["field-row:PhoneNumbers:generalDemoPageTRHomePhone"], true);
assert(hiddenRow.hidden && !hiddenRow.disabled,
  "Hiding a student group member must not disable its submitted control");

var fragment = source("web_root\\admin\\students\\generaldemographics.iisd_configuration.content.footer.txt");
eval(loadFunction(fragment, "positionLegalSuffix"));
var warnings = [];
console.warn = function (message) { warnings.push(message); };
var legalElements = {};
function legalSelection(node) {
  return {
    0: node, length: node ? 1 : 0,
    closest: function () { return legalSelection(node && node.row); },
    filter: function () { return this; },
    parent: function () { return legalSelection(node && node.parent); },
    is: function (other) { return !!node && node === other[0]; },
    after: function (other) {
      var rows = node.parent.rows;
      rows.splice(rows.indexOf(other[0]), 1);
      rows.splice(rows.indexOf(node) + 1, 0, other[0]);
      return this;
    },
    width: function (value) { node.width = value; return this; },
    insertAfter: function (other) { node.insertedAfter = other[0]; return this; }
  };
}
$j = function (selector) { return legalSelection(legalElements[selector]); };
positionLegalSuffix();
assert(warnings.length === 0, "Absent optional legal controls must be ignored");
legalElements["#legalLastName"] = {};
legalElements["#legalSuffixTextInput"] = {};
positionLegalSuffix();
assert(legalElements["#legalSuffixTextInput"].width === 50 &&
  legalElements["#legalSuffixTextInput"].insertedAfter === legalElements["#legalLastName"],
  "Legal suffix must be 50 pixels wide and follow the legal last name control");
delete legalElements["#legalLastName"];
positionLegalSuffix();
assert(warnings.length === 1, "A legal suffix without its target must report the missing field");
WScript.Echo("Student demographics checks passed.");
