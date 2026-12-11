// Run with: cscript //nologo tests\submit-buttons.test.js
if (!Array.prototype.indexOf) Array.prototype.indexOf = function (value) {
  for (var i = 0; i < this.length; i++) if (this[i] === value) return i;
  return -1;
};
if (!Array.prototype.forEach) Array.prototype.forEach = function (fn) {
  for (var i = 0; i < this.length; i++) fn(this[i], i);
};
if (!Array.prototype.filter) Array.prototype.filter = function (fn) {
  var result = [];
  this.forEach(function (item, index) { if (fn(item, index)) result.push(item); });
  return result;
};
if (!Array.prototype.some) Array.prototype.some = function (fn) {
  for (var i = 0; i < this.length; i++) if (fn(this[i], i)) return true;
  return false;
};
if (!Array.prototype.map) Array.prototype.map = function (fn) {
  var result = [];
  this.forEach(function (item, index) { result.push(fn(item, index)); });
  return result;
};
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
function source(path) { return fso.OpenTextFile(fso.BuildPath(root, path), 1).ReadAll(); }
function load(code, name) {
  var start = code.indexOf("function " + name + "("), open = code.indexOf("{", start), depth = 1, i = open + 1;
  if (start < 0) throw new Error("Missing " + name);
  while (depth && i < code.length) {
    if (code.charAt(i) === "{") depth++;
    if (code.charAt(i) === "}") depth--;
    i++;
  }
  if (depth) throw new Error("Unclosed " + name);
  return code.substring(start, i);
}
function assert(value, message) { if (!value) throw new Error(message); }
function List(items) {
  this.items = items;
  this.length = items.length;
  for (var i = 0; i < items.length; i++) this[i] = items[i];
}
List.prototype.filter = function (fn) {
  return new List(this.items.filter(function (item, index) { return fn.call(item, index); }));
};
List.prototype.not = function () { return this; };
List.prototype.children = function () { return new List([]); };
List.prototype.is = function () { return !!this.items[0].disabled; };
List.prototype.parents = function () { return new List([]); };
List.prototype.first = function () { return this.items[0] || new List([]); };
List.prototype.each = function (fn) {
  this.items.forEach(function (item, index) { fn.call(item, index); });
  return this;
};
function Element(tag) {
  this.tag = tag;
  this.length = 1;
  this[0] = this;
  this.attrs = {};
  this.props = {};
  this.handlers = {};
  this.items = [];
}
var ids = {};
Element.prototype.attr = function (key, value) {
  if (arguments.length === 1) return this.attrs[key];
  this.attrs[key] = value;
  if (key === "id") ids[value] = this;
  return this;
};
Element.prototype.prop = function (key, value) { this.props[key] = value; return this; };
Element.prototype.text = function (value) { this.label = value; return this; };
Element.prototype.addClass = function (value) { this.className = value; return this; };
Element.prototype.css = function () { return this; };
Element.prototype.on = function (name, fn) { this.handlers[name] = fn; return this; };
Element.prototype.empty = function () { this.items = []; return this; };
Element.prototype.append = function (item) {
  if (item.owner) {
    var index = item.owner.items.indexOf(item);
    if (index !== -1) item.owner.items.splice(index, 1);
  }
  item.owner = this;
  this.items.push(item);
  return this;
};
Element.prototype.prepend = function (item) {
  this.append(item);
  this.items.pop();
  this.items.unshift(item);
  return this;
};
Element.prototype.before = function (item) {
  var parent = this.owner;
  parent.append(item);
  parent.items.pop();
  parent.items.splice(parent.items.indexOf(this), 0, item);
  return this;
};
Element.prototype.after = function (item) {
  var parent = this.owner;
  parent.append(item);
  parent.items.pop();
  parent.items.splice(parent.items.indexOf(this) + 1, 0, item);
  return this;
};
Element.prototype.parent = function () { return this.owner; };
Element.prototype.is = function (other) { return this === other; };
Element.prototype.children = function () { return new List(this.items); };
Element.prototype.find = function () { return new List(this.candidates || []); };
Element.prototype.closest = function (selector) {
  if (selector === "form") return this.form || new List([]);
  return this.inFooter ? new List([this]) : new List([]);
};
function $j(value) {
  if (typeof value !== "string") return value;
  if (value.charAt(0) === "#") return ids[value.substring(1)] || new List([]);
  return new Element(value);
}
function isHeaderRow() { return false; }
var errors = [];
var console = { error: function (message) { errors.push(message); }, info: function () {}, warn: function () {} };
var observerCallback;
var window = { MutationObserver: function (callback) {
  observerCallback = callback;
  this.observe = function () {};
} };

function runPage(kind) {
  var settings = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\" +
    (kind === "student" ? "student-settings.js" : "staff-settings.js"));
  var runtime = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\" +
    (kind === "student" ? "student-edit.js" : "staff-edit.js")).replace(/\r\n/g, "\n");
  eval(load(settings, "isSubmitButtonKey"));
  eval(load(settings, "getOrderableField"));
  eval(load(settings, "renderOrder"));
  eval(load(settings, "moveOrderItem"));
  eval(load(settings, "addSubmitButton"));
  eval(load(runtime, "createSubmitRows"));
  eval(load(runtime, "positionFirstSubmitRow"));

  var config = { order: ["Name"], columnGroups: [], additionalFields: [] };
  var $orderBody = new Element("tbody"), persistCount = 0;
  var $status = { text: function () {} };
  function setStatus(message) { $status.text(message); }
  function getOrderableFields() { return [{ key: "Name", label: "Name", access: "Read/Write" }]; }
  function getGroupedFieldKeys() { return {}; }
  function getGroupByOrderKey() { return null; }
  function parseGroupRowOrderKey() { return null; }
  function createAccessSelect() { return new Element("select"); }
  function createFreeFormCell() { return new Element("td"); }
  function persistToField() { persistCount++; }

  for (var i = 0; i < 5; i++) addSubmitButton();
  assert(config.order.length === 6 && $orderBody.items.length === 6, kind + ": five buttons must be added");
  var keys = config.order.slice(1);
  assert(keys.filter(function (key, index) { return keys.indexOf(key) === index && isSubmitButtonKey(key); }).length === 5,
    kind + ": button keys must be unique");
  moveOrderItem(3, 0);
  assert(config.order[0] === keys[2], kind + ": button must be movable to the first position");
  assert($orderBody.items[0].items.length === 5 && $orderBody.items[0].items[2].items.length === 0 &&
    $orderBody.items[0].items[4].items[0].label === "Remove",
    kind + ": Submit removal must appear in the rightmost action column");
  $orderBody.items[0].items[4].items[0].handlers.click();
  assert(config.order.indexOf(keys[2]) === -1 && config.order.indexOf(keys[0]) !== -1 &&
    config.order.length === 5 && persistCount === 7, kind + ": remove must affect only the selected button and persist");

  var form = new Element("form"), table = new Element("table"), body = new Element("tbody");
  table.form = form;
  var heading = new Element("heading"), field = new Element("field"), cell = new Element("cell");
  cell.attrs.colspan = "2";
  field.append(cell);
  body.append(heading); body.append(field);
  var submits = 0, validations = 0, valid = false;
  var original = new Element("original");
  original.form = form;
  original.inFooter = true;
  original.click = function () { validations++; if (valid) submits++; };
  var other = new Element("other");
  other.form = form;
  form.candidates = [other, original];
  var rows = createSubmitRows([keys[0], "Name", keys[1], keys[0]], table, body);
  assert(rows[keys[0]] && rows[keys[1]] && body.items.length === 4,
    kind + ": distinct configured buttons must create separate rows without duplicates");
  var button = rows[keys[0]][0].items[0].items[0];
  button.handlers.click();
  assert(validations === 1 && submits === 0, kind + ": click must use original validation path");
  valid = true;
  rows[keys[1]][0].items[0].items[0].handlers.click();
  assert(validations === 2 && submits === 1, kind + ": click must activate the original button");
  original.disabled = true;
  observerCallback();
  assert(button.props.disabled && rows[keys[1]][0].items[0].items[0].props.disabled,
    kind + ": extra buttons must follow the disabled original");
  original.disabled = false;
  observerCallback();
  assert(!button.props.disabled && !rows[keys[1]][0].items[0].items[0].props.disabled,
    kind + ": extra buttons must re-enable with the original");
  positionFirstSubmitRow([{ field: keys[0], row: rows[keys[0]][0] }, { field: "Name", row: field },
    { field: keys[1], row: rows[keys[1]][0] }], rows, body);
  assert(body.items[0] === heading && body.items[1] === rows[keys[0]][0] && body.items[2] === field,
    kind + ": first-position button must precede the first configured row without moving the preceding heading");
  var orderedRows = [{ field: keys[0], row: rows[keys[0]][0] }, { field: "Name", row: field },
    { field: keys[1], row: rows[keys[1]][0] }];
  var submitRows = rows, $studentTableBody = body, $facultyTableBody = body;
  var orderingStart = runtime.indexOf("if (orderedRows.length) {", runtime.indexOf("function positionFirstSubmitRow"));
  var orderingEnd = runtime.indexOf("\n        }\n\n        for (var relatedIndex", orderingStart);
  assert(orderingStart !== -1 && orderingEnd !== -1, kind + ": runtime ordering block must exist");
  eval(runtime.substring(orderingStart, orderingEnd));
  assert(body.items[0] === heading && body.items[1] === rows[keys[0]][0] &&
    body.items[2] === field && body.items[3] === rows[keys[1]][0],
    kind + ": runtime must place multiple buttons around fields in configured order");

  var failedBody = new Element("tbody");
  form.candidates = [other];
  other.inFooter = false;
  original.inFooter = false;
  form.candidates.push(original);
  errors = [];
  var failedRows = createSubmitRows([keys[0]], table, failedBody);
  var failedCell = failedRows[keys[0]][0].items[0];
  assert(errors.length === 1 && failedCell.items[0].props.disabled && failedCell.items.length === 2,
    kind + ": ambiguous original must disable the extra button and surface the error");
  form.candidates = [];
  errors = [];
  createSubmitRows([keys[0]], table, new Element("tbody"));
  assert(errors.length === 1, kind + ": missing original must be reported");
}
runPage("student");
runPage("staff");
WScript.Echo("Submit button configuration and runtime checks passed.");
