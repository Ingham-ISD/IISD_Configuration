// Run with: cscript //nologo tests\provider-horizontal-groups.test.js
if (!Array.isArray) Array.isArray = function (v) { return Object.prototype.toString.call(v) === "[object Array]"; };
if (!Array.prototype.indexOf) Array.prototype.indexOf = function (v) { for (var i = 0; i < this.length; i++) if (this[i] === v) return i; return -1; };
if (!Array.prototype.forEach) Array.prototype.forEach = function (f) { for (var i = 0; i < this.length; i++) f(this[i], i, this); };
if (!Array.prototype.map) Array.prototype.map = function (f) { var a = []; for (var i = 0; i < this.length; i++) a.push(f(this[i], i, this)); return a; };
if (!Array.prototype.filter) Array.prototype.filter = function (f) { var a = []; for (var i = 0; i < this.length; i++) if (f(this[i], i, this)) a.push(this[i]); return a; };
if (!Array.prototype.some) Array.prototype.some = function (f) { for (var i = 0; i < this.length; i++) if (f(this[i], i, this)) return true; return false; };
if (!Array.prototype.every) Array.prototype.every = function (f) { for (var i = 0; i < this.length; i++) if (!f(this[i], i, this)) return false; return true; };
if (!Object.keys) Object.keys = function (v) { var a = []; for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) a.push(k); return a; };
if (!Object.create) Object.create = function () { return {}; };
if (!String.prototype.trim) String.prototype.trim = function () { return this.replace(/^\s+|\s+$/g, ""); };
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
function source(path) { return fso.OpenTextFile(fso.BuildPath(root, path), 1).ReadAll(); }
function assert(value, message) { if (!value) throw new Error(message); }
function loadFunction(code, name) {
  var start = code.indexOf("function " + name + "("), open = code.indexOf("{", start), depth = 1, i = open + 1;
  assert(start !== -1, "Missing function " + name);
  while (depth && i < code.length) {
    if (code.charAt(i) === "{") depth++;
    if (code.charAt(i) === "}") depth--;
    i++;
  }
  return code.substring(start, i);
}
var window = {}, messages = [], console = { error: function (message) { messages.push(message); }, warn: function () {} };
eval(source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\registrations.js"));
var manifest = eval("(" + source("TSDMedical\\web_root\\admin\\iisd_configuration\\registrations\\registration_TSDMedical.json") + ")");
function definition() { return { fields: [], studentFields: [], extensionFields: [] }; }
var pageDefinition = definition();
var errors = window.IISDRegistrations.merge([{ filename: "registration_TSDMedical.json", data: manifest }],
  "student-emergency", pageDefinition, []);
assert(!errors.length && pageDefinition.providerGroups.length === 1 &&
  pageDefinition.providerGroups[0].members.length === 11 && pageDefinition.extensionFields.length === 14,
  "The TSDMedical registration must load all fields and its complete provider group");
var provider = pageDefinition.providerGroups[0];
var transferDefinition = { fields: [], extensionFields: [] };
var transferManifest = { version: 1, plugin: "TransferVendor",
  pages: { "student-edittransfer1": "/admin/students/edittransfer1.vendor.content.footer.txt" },
  fields: [{ id: "vendor.extra", label: "Extra", source: "student", field: "extra",
    coreTable: "Students", rows: { "student-edittransfer1": "iisdStudent_extra" } }] };
assert(!window.IISDRegistrations.merge([{ filename: "registration_TransferVendor.json", data: transferManifest }],
  "student-edittransfer1", transferDefinition, []).length && transferDefinition.studentFields.length === 1,
  "Transfer registrations must retain student-source fields even when the definition starts without a catalog");
assert(window.IISDRegistrations.findProviderGroup(pageDefinition, {
  source: "extension", field: "MED_ASTHMA", table: "U_TSD_MEDICAL"
}).id === provider.id, "Provider mapping lookup must use case-insensitive extension and field names");
var badManifest = eval("(" + source("TSDMedical\\web_root\\admin\\iisd_configuration\\registrations\\registration_TSDMedical.json") + ")");
badManifest.columnGroups[0].members.push(badManifest.columnGroups[0].members[0]);
assert(window.IISDRegistrations.merge([{ filename: "registration_TSDMedical.json", data: badManifest }],
  "student-emergency", definition(), []).length > 0, "Duplicate group members must be rejected");
badManifest.columnGroups[0].members.pop();
badManifest.columnGroups[0].members[0] = "unknown";
assert(window.IISDRegistrations.merge([{ filename: "registration_TSDMedical.json", data: badManifest }],
  "student-emergency", definition(), []).length > 0, "Unknown group members must be rejected");

var settings = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\student-settings.js");
eval(loadFunction(settings, "getMappingOrderKey"));
eval(loadFunction(settings, "getGroupOrderKey"));
eval(loadFunction(settings, "getGroupById"));
eval(loadFunction(settings, "addProviderMapping"));
var config = { order: ["Doctor"], columnGroups: [], additionalFields: [], hiddenFields: [], readOnlyFields: [] };
function mapping(member, id) {
  return { orderId: id, field: member.field, table: member.table, source: "extension", label: member.field };
}
var first = mapping(provider.members[0], "mapping-first"), second = mapping(provider.members[1], "mapping-second");
config.additionalFields.push(first);
config.order.push(getMappingOrderKey(first));
addProviderMapping(provider, first);
config.additionalFields.push(second);
config.order.push(getMappingOrderKey(second));
addProviderMapping(provider, second);
assert(config.columnGroups.length === 1 && config.columnGroups[0].providerGroup === true &&
  config.order.join(",") === "Doctor,group:" + provider.id &&
  config.columnGroups[0].layout === provider.layout &&
  config.columnGroups[0].members.join(",") === "mapping:mapping-first,mapping:mapping-second",
  "Adding members must create one fixed group and retain only the group in the main order");

var layouts = [];
function UIElement() { this.properties = {}; this.attributes = {}; }
UIElement.prototype.addClass = function (value) {
  if (value === "group-layout") layouts.push(this);
  return this;
};
UIElement.prototype.attr = function (name, value) { this.attributes[name] = value; return this; };
UIElement.prototype.prop = function (name, value) { this.properties[name] = value; return this; };
UIElement.prototype.val = function (value) { this.value = value; return this; };
UIElement.prototype.text = UIElement.prototype.append = UIElement.prototype.empty = function () { return this; };
var fixedGroup = config.columnGroups[0];
var ordinaryGroup = { groupId: "group-ordinary", label: "Ordinary", headerMode: "new",
  layout: "vertical", memberOrder: [], members: [] };
fixedGroup.layout = "vertical";
window.IISDRegistrations.applyProviderGroupLayouts(pageDefinition, {
  columnGroups: [fixedGroup, ordinaryGroup, { groupId: "group-unavailable", providerGroup: true, layout: "vertical" }]
});
assert(fixedGroup.layout === provider.layout && ordinaryGroup.layout === "vertical",
  "Registered provider layouts must override stale saved values without changing ordinary groups");
var testGroups = [
  { groupId: fixedGroup.groupId, label: fixedGroup.label, headerMode: fixedGroup.headerMode,
    headerRowId: fixedGroup.headerRowId, layout: fixedGroup.layout, providerGroup: true,
    memberOrder: [], members: [] },
  ordinaryGroup
];
new Function("$j", "$groupsContainer", "config", "originalContactTypesDisabled", "getUnassignedFields",
  loadFunction(settings, "renderColumnGroups") + "\nrenderColumnGroups();")(
  function () { return new UIElement(); }, new UIElement(), { columnGroups: testGroups }, false,
  function () { return []; });
assert(layouts.length === 2 && layouts[0].value === provider.layout &&
  layouts[0].properties.disabled === true && layouts[0].attributes.title &&
  layouts[1].value === "vertical" && layouts[1].properties.disabled === false,
  "Provider layout must show its registered direction and be disabled; ordinary groups remain editable");

var handlerStart = settings.indexOf('$groupsContainer.on("change", ".group-layout", function () {');
var handlerEnd = settings.indexOf("\n  });", handlerStart);
assert(handlerStart !== -1 && handlerEnd !== -1, "Group layout change handler is missing");
var layoutHandler, persisted = 0;
var eventContainer = { on: function (event, selector, handler) { layoutHandler = handler; } };
new Function("$groupsContainer", "$j", "getGroupById", "persistToField", "setStatus",
  settings.substring(handlerStart, handlerEnd + "\n  });".length))(
  eventContainer,
  function (element) { return { closest: function () { return { attr: function () { return element.groupId; } }; },
    val: function () { return element.value; } }; },
  function (id) { return id === testGroups[0].groupId ? testGroups[0] : ordinaryGroup; },
  function () { persisted++; }, function () {});
layoutHandler.call({ groupId: testGroups[0].groupId, value: "vertical" });
assert(testGroups[0].layout === provider.layout && persisted === 0,
  "A change event must not override a provider-defined direction");
layoutHandler.call({ groupId: ordinaryGroup.groupId, value: "horizontal" });
assert(ordinaryGroup.layout === "horizontal" && persisted === 1,
  "A normal group layout change must remain editable and be saved");

eval(loadFunction(settings, "parseGroupRowOrderKey"));
eval(loadFunction(settings, "removeMapping"));
function removeEmptyMichiganGeneralGroup() {}
function renderOrder() {}
function renderColumnGroups() {}
function renderExtensionCatalog() {}
function persistToField() {}
function setStatus() {}
removeMapping("mapping:mapping-first");
assert(config.columnGroups.length === 1 && config.columnGroups[0].members.length === 1 &&
  config.additionalFields.length === 1, "Removing one mapping must preserve the remaining provider group");
removeMapping("mapping:mapping-second");
assert(!config.columnGroups.length && !config.additionalFields.length && config.order.join(",") === "Doctor",
  "Removing the last mapping must remove the empty provider group");
config.additionalFields.push(first, second);
config.order.push(getMappingOrderKey(first));
addProviderMapping(provider, first);
config.order.push(getMappingOrderKey(second));
addProviderMapping(provider, second);

function node(tag, id, name) {
  return { tag: tag, id: id || "", name: name || "", children: [], parent: null, display: "",
    disabled: false, value: "preserved" };
}
function append(parent, child) {
  if (child.parent) child.parent.children.splice(child.parent.children.indexOf(child), 1);
  child.parent = parent;
  parent.children.push(child);
}
function descendants(parent) {
  var result = [];
  parent.children.forEach(function (child) { result.push(child); result = result.concat(descendants(child)); });
  return result;
}
var documentRoot, formTable, formBody, template, row, content, fieldNodes, mappingRows, providerRows, $studentTableBody, $studentTable;
function matches(element, selector) {
  if (selector === ".iisd-extension-templates") return element === template;
  if (selector === "[name]") return !!element.name;
  if (selector === "input, select, textarea") return ["input", "select", "textarea"].indexOf(element.tag) !== -1;
  if (selector === "td, th") return element.tag === "td" || element.tag === "th";
  var id = /^\[id='([^']+)'\]$/.exec(selector);
  if (id) return element.id === id[1];
  return element.tag === selector;
}
function List(items) {
  this.length = items.length;
  for (var i = 0; i < items.length; i++) this[i] = items[i];
}
List.prototype.filter = function (selector) {
  var result = [];
  for (var i = 0; i < this.length; i++) {
    if (typeof selector === "function" ? selector.call(this[i], i, this[i]) : matches(this[i], selector)) result.push(this[i]);
  }
  return new List(result);
};
List.prototype.children = function (selector) {
  var result = [];
  for (var i = 0; i < this.length; i++) result = result.concat(this[i].children);
  return new List(result).filter(selector);
};
List.prototype.find = function (selector) {
  var result = [];
  for (var i = 0; i < this.length; i++) result = result.concat(descendants(this[i]));
  return new List(result).filter(selector);
};
List.prototype.closest = function (selector) {
  var item = this[0];
  while (item && !matches(item, selector)) item = item.parent;
  return new List(item ? [item] : []);
};
List.prototype.parent = function () { return new List(this.length && this[0].parent ? [this[0].parent] : []); };
List.prototype.is = function (other) { return this.length && other.length && this[0] === other[0]; };
List.prototype.eq = function (index) { return new List(index < this.length ? [this[index]] : []); };
List.prototype.first = function () { return this.eq(0); };
List.prototype.each = function (f) { for (var i = 0; i < this.length; i++) f.call(this[i], i, this[i]); return this; };
List.prototype.has = function (item) { return new List(this.length && descendants(this[0]).indexOf(item) !== -1 ? [this[0]] : []); };
List.prototype.attr = function (name) { return this.length ? this[0][name] : undefined; };
List.prototype.css = function (name, value) {
  if (arguments.length === 1) return this[0].display;
  for (var i = 0; i < this.length; i++) this[i].display = value;
  return this;
};
List.prototype.hide = function () { return this.css("display", "none"); };
List.prototype.detach = function () {
  for (var i = 0; i < this.length; i++) {
    var item = this[i];
    if (item.parent) item.parent.children.splice(item.parent.children.indexOf(item), 1);
    item.parent = null;
  }
  return this;
};
List.prototype.append = function (other) {
  for (var i = 0; i < other.length; i++) append(this[0], other[i]);
  return this;
};
function $j(value) {
  if (typeof value !== "string") return new List(value ? [value] : []);
  return new List(descendants(documentRoot)).filter(value);
}
function getMappingByOrderKey(key) {
  return config.additionalFields.filter(function (item) { return getMappingOrderKey(item) === key; })[0] || null;
}
function reportProviderGroupError(groupId, message) { messages.push(message + groupId); }
function setupFixture() {
  documentRoot = node("root");
  formTable = node("table");
  formBody = node("tbody");
  template = node("table");
  row = node("tr", provider.containerId);
  var label = node("td"), cell = node("td");
  append(documentRoot, formTable);
  append(formTable, formBody);
  append(documentRoot, template);
  append(template, row);
  append(row, label);
  append(row, cell);
  content = cell;
  fieldNodes = [];
  provider.members.forEach(function (member) {
    var field = node("div", member.rowId), input = node("input", "", "rendered_" + member.field);
    field.display = "inline-block";
    append(field, input);
    append(content, field);
    fieldNodes.push(field);
  });
  mappingRows = {};
  providerRows = {};
  $studentTableBody = new List([formBody]);
  $studentTable = new List([formTable]);
}
var runtime = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\student-edit.js");
eval(loadFunction(runtime, "prepareProviderGroups"));
eval(loadFunction(runtime, "getRowsForColumnGroup"));
config.columnGroups[0].memberOrder.reverse();
setupFixture();
prepareProviderGroups();
assert(row.parent === formBody && content.children[content.children.length - 2] === fieldNodes[1] &&
  content.children[content.children.length - 1] === fieldNodes[0],
  "The provider's original row and selected divs must be moved in configured order");
assert(fieldNodes[0].display === "inline-block" && fieldNodes[1].display === "inline-block" &&
  fieldNodes[2].display === "none" && !fieldNodes[2].children[0].disabled &&
  fieldNodes[2].children[0].value === "preserved" &&
  mappingRows[first.orderId][0] === fieldNodes[0],
  "Selected controls must be visible and unselected controls hidden without disabling or changing them");
fieldNodes[0].display = "none";
fieldNodes[1].display = "none";
assert(getRowsForColumnGroup(config.columnGroups[0])[0][0] === row && row.display === "none",
  "An entirely hidden provider group must hide its original row");
setupFixture();
fieldNodes[0].children[0].name = "[unresolved]field";
messages = [];
prepareProviderGroups();
assert(row.parent === template && !providerRows[provider.id] && messages.length === 1 &&
  fieldNodes[2].display === "inline-block",
  "Invalid selected bindings must be reported before moving or hiding any template content");
setupFixture();
fieldNodes[2].children[0].name = "[unresolved]field";
messages = [];
prepareProviderGroups();
assert(row.parent === template && !providerRows[provider.id] && messages.length === 1,
  "Unselected controls remain enabled, so unresolved bindings must also reject the row");
WScript.Echo("Provider horizontal group checks passed.");
