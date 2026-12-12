// Run with: cscript //nologo tests\group-borders.test.js
if (!Array.prototype.filter) Array.prototype.filter = function (f) { var a = []; for (var i = 0; i < this.length; i++) if (f(this[i], i)) a.push(this[i]); return a; };
if (!Array.prototype.forEach) Array.prototype.forEach = function (f) { for (var i = 0; i < this.length; i++) f(this[i], i); };
if (!Array.prototype.some) Array.prototype.some = function (f) { for (var i = 0; i < this.length; i++) if (f(this[i], i)) return true; return false; };
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
var source = fso.OpenTextFile(fso.BuildPath(root, "IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\staff-edit.js"), 1).ReadAll();
var start = source.indexOf("function styleFacultyGroup("), open = source.indexOf("{", start), depth = 1, end = open + 1;
if (start < 0) throw new Error("Missing group styling function");
while (depth) { if (source.charAt(end) === "{") depth++; if (source.charAt(end) === "}") depth--; end++; }
eval(source.substring(start, end));
start = source.indexOf("function styleTrailingFacultyGroups(");
open = source.indexOf("{", start); depth = 1; end = open + 1;
if (start < 0) throw new Error("Missing trailing group styling function");
while (depth) { if (source.charAt(end) === "{") depth++; if (source.charAt(end) === "}") depth--; end++; }
eval(source.substring(start, end));
function assert(value, message) { if (!value) throw new Error(message); }
function wrap(nodes) {
  return {
    0: nodes[0], length: nodes.length,
    attr: function (name) { return nodes[0][name]; },
    index: function (item) {
      for (var i = 0; i < nodes.length; i++) if (nodes[i] === item[0]) return i;
      return -1;
    },
    slice: function (index) { return wrap(nodes.slice(index)); },
    css: function (name, value) {
      if (typeof name === "string" && arguments.length === 1) return nodes[0].style[name];
      var props = typeof name === "string" ? {} : name;
      if (typeof name === "string") props[name] = value;
      for (var key in props) nodes[0].style[key] = props[key];
      return this;
    },
    children: function () { return wrap(nodes[0].cells); },
    first: function () { return wrap(nodes.slice(0, 1)); },
    each: function (callback) { for (var i = 0; i < nodes.length; i++) callback.call(nodes[i], i); }
  };
}
function $j(node) { return wrap([node]); }
function row(cellCount, hidden) {
  var node = { style: { display: hidden ? "none" : "table-row" }, cells: [] };
  for (var i = 0; i < cellCount; i++) node.cells.push({ style: {} });
  return wrap([node]);
}
var header = row(1), first = row(2), last = row(2), hidden = row(2, true);
styleFacultyGroup([header, first, last, hidden], [header]);
assert(header[0].cells[0].style["border-top"] === "2px solid #ccc" &&
  header[0].cells[0].style["border-bottom"] === "1px solid #ccc" &&
  header[0].cells[0].style["border-left"] === "2px solid #ccc" &&
  header[0].cells[0].style["border-right"] === "2px solid #ccc" &&
  !header[0].cells[0].style["padding-left"], "Header must be included in the outer box without member indentation");
assert(first[0].cells[0].style["border-left"] === "2px solid #ccc" &&
  first[0].cells[0].style["border-right"] === "1px solid #ccc" &&
  first[0].cells[1].style["border-left"] === "1px solid #ccc" &&
  first[0].cells[1].style["border-right"] === "2px solid #ccc" &&
  first[0].cells[0].style["padding-left"] === "2em", "Member columns must have inner borders and outer edges");
assert(last[0].cells[0].style["border-top"] === "1px solid #ccc" &&
  last[0].cells[1].style["border-bottom"] === "2px solid #ccc" &&
  !hidden[0].cells[0].style["border-bottom"], "The last visible member must form the bottom edge");
var single = row(1);
styleFacultyGroup([single], []);
assert(single[0].cells[0].style["border-top"] === "2px solid #ccc" &&
  single[0].cells[0].style["border-bottom"] === "2px solid #ccc",
  "A single visible row needs both outer edges");
var status = row(2), configuredHeader = row(1), configuredLast = row(2);
configuredHeader[0]["class"] = "headerrow";
var trailingHeader = row(1), trailingMember = row(2);
trailingHeader[0]["class"] = "headerRow";
var secondHeader = row(1), secondMember = row(2);
secondHeader[0]["class"] = "headerrow";
var tableRows = [status[0], configuredHeader[0], configuredLast[0],
  trailingHeader[0], trailingMember[0], secondHeader[0], secondMember[0]];
var $facultyTableBody = { children: function () { return wrap(tableRows); } };
styleTrailingFacultyGroups([]);
styleTrailingFacultyGroups(undefined);
styleTrailingFacultyGroups([{ row: row(2) }]);
assert(!trailingMember[0].cells[0].style["border-top"],
  "Missing or unmatched configured rows must not style unrelated rows");
styleTrailingFacultyGroups([{ row: status }, { row: configuredHeader }, { row: configuredLast }]);
assert(!configuredHeader[0].cells[0].style["border-top"] &&
  !configuredLast[0].cells[0].style["border-top"],
  "Rows after Status but inside the configured ordering must not receive trailing group styling");
assert(trailingHeader[0].cells[0].style["border-top"] === "2px solid #ccc" &&
  trailingMember[0].cells[0].style["border-bottom"] === "2px solid #ccc" &&
  secondHeader[0].cells[0].style["border-top"] === "2px solid #ccc" &&
  secondMember[0].cells[0].style["padding-left"] === "2em",
  "Rows after the last ordered row must retain separate header-based groups and indentation");
var noStatusHeader = row(1), noStatusMember = row(2), lastField = row(2);
noStatusHeader[0]["class"] = "headerrow";
tableRows = [lastField[0], noStatusHeader[0], noStatusMember[0]];
styleTrailingFacultyGroups([{ row: lastField }]);
assert(noStatusMember[0].cells[0].style["border-bottom"] === "2px solid #ccc",
  "Trailing grouping must work without a Status row");
WScript.Echo("Faculty group border checks passed.");
