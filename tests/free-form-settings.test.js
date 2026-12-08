// Run with: cscript //nologo tests\free-form-settings.test.js
if (!Array.isArray) Array.isArray = function (x) { return Object.prototype.toString.call(x) === "[object Array]"; };
if (!Object.keys) Object.keys = function (x) { var a = []; for (var k in x) if (Object.prototype.hasOwnProperty.call(x, k)) a.push(k); return a; };
if (!Array.prototype.indexOf) Array.prototype.indexOf = function (x) { for (var i = 0; i < this.length; i++) if (this[i] === x) return i; return -1; };
if (!Array.prototype.forEach) Array.prototype.forEach = function (f) { for (var i = 0; i < this.length; i++) f(this[i], i); };
if (!Array.prototype.filter) Array.prototype.filter = function (f) { var a = []; this.forEach(function (x, i) { if (f(x, i)) a.push(x); }); return a; };
if (!Array.prototype.map) Array.prototype.map = function (f) { var a = []; this.forEach(function (x, i) { a.push(f(x, i)); }); return a; };
if (!Array.prototype.some) Array.prototype.some = function (f) { for (var i = 0; i < this.length; i++) if (f(this[i], i)) return true; return false; };
if (!Array.prototype.every) Array.prototype.every = function (f) { for (var i = 0; i < this.length; i++) if (!f(this[i], i)) return false; return true; };
if (!Array.prototype.find) Array.prototype.find = function (f) { for (var i = 0; i < this.length; i++) if (f(this[i], i)) return this[i]; };
if (!String.prototype.trim) String.prototype.trim = function () { return this.replace(/^\s+|\s+$/g, ""); };
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
var source = fso.OpenTextFile(fso.BuildPath(root, "web_root\\admin\\iisd_configuration\\config-staff-demographics.js"), 1).ReadAll();
function load(name) {
  var start = source.indexOf("function " + name + "("), open = source.indexOf("{", start), depth = 1, i = open + 1;
  if (start < 0) throw new Error("Missing " + name);
  while (depth) { if (source.charAt(i) === "{") depth++; if (source.charAt(i) === "}") depth--; i++; }
  return source.substring(start, i);
}
eval(load("getCodesetKey"));
eval(load("getCodesetValue"));
eval(load("createFreeFormCell"));
eval(load("getOrderableFields"));
eval(load("isSubmitButtonKey"));
eval(load("getOrderableField"));
eval(load("renderOrder"));
eval(load("renderColumnGroups"));
eval(load("readConfig").replace('} catch (error) {', '} catch (error) { throw error;'));
eval(load("validMapping"));
eval(load("validColumnGroup"));
eval(load("normalizeGroupMemberOrder"));
eval(load("parseGroupRowOrderKey"));
eval(load("persistToField"));
function assert(value, message) { if (!value) throw new Error(message); }
function Element(tag) { this.tag = tag; this.children = []; this.attrs = {}; this.props = {}; this.handlers = {}; }
Element.prototype.attr = function (name, value) { if (arguments.length === 1) return this.attrs[name]; this.attrs[name] = value; return this; };
Element.prototype.prop = function (name, value) { if (arguments.length === 1) return this.props[name]; this.props[name] = value; return this; };
Element.prototype.addClass = function (name) { this.attrs["class"] = name; return this; };
Element.prototype.text = function (value) { this.label = value; return this; };
Element.prototype.val = function (value) { this.value = value; return this; };
Element.prototype.append = function () { for (var i = 0; i < arguments.length; i++) this.children.push(arguments[i]); return this; };
Element.prototype.empty = function () { this.children = []; return this; };
Element.prototype.on = function (event, fn) { this.handlers[event] = fn; return this; };
function $j(value) { return typeof value === "string" ? new Element(value) : value; }
var defaults = [["title", "Title"], ["email_addr", "Email"]];
var config = { order: ["title", "email_addr", "group:group-1"], readOnlyFields: [], hiddenFields: [],
  autocompleteSettings: { "Department": { allowFreeForm: true } },
  additionalFields: [
    { source: "extension", table: "U_IISD_Teachers", field: "Department", label: "Renamed Dept", orderId: "mapping-old" },
    { source: "extension", table: "U_IISD_Teachers", field: "Program", label: "Renamed Program", orderId: "mapping-program" },
    { source: "teacher", table: "", field: "other", label: "Title", orderId: "mapping-fake" }
  ],
  columnGroups: [{ groupId: "group-1", label: "Staff", headerMode: "new",
    members: ["mapping:mapping-old", "mapping:mapping-program", "mapping:mapping-fake"],
    memberOrder: [{ fieldKey: "mapping:mapping-old" }, { fieldKey: "mapping:mapping-program" }, { fieldKey: "mapping:mapping-fake" }] }] };
var $orderBody = new Element("tbody"), $groupsContainer = new Element("div"), persisted, saved, savedField;
var JSON = { stringify: function (value) { persisted = value.autocompleteSettings; return "serialized"; },
  parse: function () { return saved; } };
var $configField = { val: function (value) { if (arguments.length) savedField = value; return "saved"; } };
var $status = { text: function (message) { throw new Error(message); } };
function getFieldAccess() { return "Read/Write"; }
function getMappingOrderKey(m) { return "mapping:" + m.orderId; }
function getGroupOrderKey(g) { return "group:" + g.groupId; }
function getGroupedFieldKeys() { var x = {}; config.columnGroups[0].members.forEach(function (key) { x[key] = true; }); return x; }
function getUnassignedFields() { return []; }
function getGroupMemberLabel(m) { return getOrderableField(m.fieldKey).label; }
function createAccessSelect() { return new Element("select"); }
renderOrder(); renderColumnGroups();
assert($orderBody.children.length === 3 && $orderBody.children[0].children.length === 4, "Order rows need four cells");
assert($orderBody.children[0].children[3].children.length === 1, "Title needs checkbox");
assert($orderBody.children[1].children[3].children.length === 0, "Other fields need an empty cell");
assert($orderBody.children[2].children[3].children.length === 0, "Groups must not have a checkbox");
var groupTable = $groupsContainer.children[0].children[3], body = groupTable.children[1];
assert(groupTable.children[0].indexOf("Allow Free-Form") !== -1, "Group table needs the header");
assert(body.children[0].children.length === 5 && body.children[0].children[3].children[0].props.checked,
  "Renamed Department needs a checked checkbox from legacy settings");
assert(!body.children[1].children[3].children[0].props.checked && body.children[2].children[3].children.length === 0,
  "Program defaults false and a misleading label must not create a checkbox");
var check = body.children[1].children[3].children[0];
check.props.checked = true; check.handlers.change.call(check);
assert(savedField === "serialized" && persisted.program.allowFreeForm === true && !persisted.title && persisted.Department.allowFreeForm,
  "A checkbox must persist only its own stable key");
assert($groupsContainer.children[0].children[3].children[1].children[1].children[3].children[0].props.checked,
  "Persisted checkbox must survive rerender");
var requiredExtensionMappings = [{ source: "extension", table: "U_IISD_Teachers", field: "Department",
  label: "Department", orderId: "mapping-iisd-department", joinKey: "DCID", writeBack: "" }];
var extensionFields = [{ table: "U_IISD_Teachers", dbTableName: "U_IISD_Users",
  field: "Department", coreTable: "Users", alternateCoreTable: "Teachers" }];
saved = { additionalFields: [{ source: "extension", table: "U_IISD_Users", field: "Department",
  label: "Renamed Dept", orderId: "mapping-old", joinKey: "DCID", writeBack: "" }],
  order: ["group:group-1"], readOnlyFields: ["mapping:mapping-old"],
  columnGroups: [{ groupId: "group-1", label: "Staff", headerMode: "new", members: ["mapping:mapping-old"] }],
  autocompleteSettings: { Department: { allowFreeForm: true } } };
var normalized = readConfig();
assert(normalized.additionalFields[0].orderId === "mapping-old" &&
  normalized.columnGroups[0].members[0] === "mapping:mapping-old" &&
  normalized.readOnlyFields[0] === "mapping:mapping-old" &&
  normalized.autocompleteSettings.Department.allowFreeForm, "Legacy mapping IDs, group references and settings must survive loading");
saved = { additionalFields: [{ source: "teacher", table: "", field: "customfield",
  label: "Custom Field", orderId: "mapping-custom", joinKey: "", writeBack: "" }],
  order: ["mapping:mapping-custom"], columnGroups: [] };
normalized = readConfig();
assert(normalized.additionalFields.some(function (mapping) {
  return mapping.source === "teacher" && mapping.field === "customfield" && mapping.orderId === "mapping-custom";
}) && normalized.order.indexOf("mapping:mapping-custom") !== -1,
  "Existing faculty mappings and their order must survive without the manual editor");
saved = { order: ["submit:submit-1", "title", "submit:submit-2", "submit:submit-1", "submit:bad id"] };
normalized = readConfig(true);
assert(normalized.order[0] === "submit:submit-1" && normalized.order[1] === "title" &&
  normalized.order[2] === "submit:submit-2" &&
  normalized.order.filter(function (key) { return key === "submit:submit-1"; }).length === 1 &&
  normalized.order.indexOf("submit:bad id") === -1,
  "Faculty reload and import normalization must preserve unique Submit buttons and their positions");
eval(load("addMapping"));
eval(load("renderExtensionCatalog"));
config = { order: [], additionalFields: [], autocompleteSettings: {} };
var $catalogBody = new Element("tbody"), catalogStatus = "";
$status = { text: function (message) { catalogStatus = message; } };
renderOrder = function () {};
renderColumnGroups = function () {};
function renderAdditional() {}
renderExtensionCatalog();
var catalogButton = $catalogBody.children[0].children[4].children[0];
catalogButton.handlers.click();
assert(config.additionalFields.length === 1 && config.additionalFields[0].field === "Department" &&
  config.additionalFields[0].joinKey === "DCID" &&
  config.order[0] === "mapping:" + config.additionalFields[0].orderId,
  "The extension catalog must still add a mapped field to the order");
catalogButton.handlers.click();
assert(config.additionalFields.length === 1 && catalogStatus.indexOf("already") !== -1,
  "The extension catalog must still reject duplicate mappings");

eval(source.substring(source.indexOf("var defaults = ["), source.indexOf("// Catalog entries")));
eval(load("makeDefaultConfig"));
eval(load("getGroupById"));
eval(load("getGroupedFieldKeys"));
eval(load("mergeDeployedColumnGroups"));
var groupDefaultsPath = fso.BuildPath(root,
  "web_root\\admin\\iisd_configuration\\default-column-groups-staff-demographics.json");
var deployedColumnGroups = eval("(" + fso.OpenTextFile(groupDefaultsPath, 1).ReadAll() + ")").groups;
config = makeDefaultConfig();
mergeDeployedColumnGroups(config);
assert(config.order.join(",") ===
  "Last_Name,preferredname,email_addr,title,gender,group:group-ethnicity,teachernumber,sif_stateprid," +
  "homeroom,homeschool,lunch_id,group:group-phone-numbers,group:group-address,ssn,dob,StaffStatus,status" &&
  config.additionalFields.length === 0,
  "Faculty defaults must match the supplied PowerSchool field order without adding custom mappings");
assert(config.columnGroups.map(function (group) { return group.groupId; }).join(",") ===
  "group-ethnicity,group-address,group-phone-numbers" &&
  config.columnGroups[0].label === "Federal Ethnicity and Race" &&
  config.columnGroups[0].headerMode === "existing" &&
  config.columnGroups[0].memberOrder.map(function (member) { return member.rowId; }).join(",") ===
    "TRFedEthnicity,TRRace,TREthnicity" &&
  config.columnGroups[1].label === "Address" &&
  config.columnGroups[1].members.join(",") === "street,city" &&
  config.columnGroups[2].label === "Phone Numbers" &&
  config.columnGroups[2].members.join(",") === "home_phone,school_phone" &&
  config.columnGroups.every(function (group) { return group.headerRowId === ""; }),
  "Faculty default groups must match the supplied PowerSchool configuration");

source = fso.OpenTextFile(fso.BuildPath(root, "web_root\\admin\\iisd_configuration\\config-student-demographics.js"), 1).ReadAll();
eval(load("getCodesetKey"));
eval(load("createFreeFormCell"));
eval(load("isHomeAddressAreaGroup"));
eval(load("getOrderableFields"));
eval(load("getOrderableField"));
eval(load("renderOrder"));
eval(load("renderColumnGroups"));
var legalNameEnabled = true, originalContactTypesDisabled = false;
var countryKey = "mapping:mapping-country";
config = { order: [countryKey], readOnlyFields: [], hiddenFields: [], autocompleteSettings: {},
  additionalFields: [{ source: "extension", table: "s_mi_stu_gc_x", field: "immCountryOfBirth",
    label: "Country of Birth", orderId: "mapping-country" }], columnGroups: [] };
defaults = [];
getGroupedFieldKeys = function () {
  var grouped = {};
  config.columnGroups.forEach(function (group) {
    group.members.forEach(function (key) { grouped[key] = true; });
  });
  return grouped;
};
function getGroupRowLabel(member) { return member.fieldKey; }
renderOrder();
assert($orderBody.children.length === 1 &&
  $orderBody.children[0].children[3].children.length === 1 &&
  !$orderBody.children[0].children[3].children[0].props.checked,
  "Student Country must offer a disabled-by-default free-form setting in the field order");
var countryCheck = $orderBody.children[0].children[3].children[0];
countryCheck.props.checked = true;
countryCheck.handlers.change.call(countryCheck);
assert(savedField === "serialized" && persisted.immcountryofbirth.allowFreeForm &&
  $orderBody.children[0].children[3].children[0].props.checked,
  "Student Country free-form must persist and survive rerender");
config.order = ["group:group-1"];
config.columnGroups = [{ groupId: "group-1", label: "Student", headerMode: "new",
  members: [countryKey], memberOrder: [{ fieldKey: countryKey }] }];
renderColumnGroups();
var studentGroup = $groupsContainer.children[0].children[3];
assert(studentGroup.children[0].indexOf("Allow Free-Form") !== -1 &&
  studentGroup.children[1].children[0].children[3].children[0].props.checked,
  "Grouped student Country fields must expose the same saved free-form setting");
countryCheck = studentGroup.children[1].children[0].children[3].children[0];
countryCheck.props.checked = false;
countryCheck.handlers.change.call(countryCheck);
assert(!persisted.immcountryofbirth.allowFreeForm &&
  !$groupsContainer.children[0].children[3].children[1].children[0].children[3].children[0].props.checked,
  "Changing grouped student Country free-form must persist and rerender");
WScript.Echo("Free-form settings rendering and persistence passed.");
