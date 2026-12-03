// Run with: cscript //nologo tests\group-borders.test.js
if (!Array.prototype.filter) Array.prototype.filter = function (f) { var a = []; for (var i = 0; i < this.length; i++) if (f(this[i], i)) a.push(this[i]); return a; };
if (!Array.prototype.forEach) Array.prototype.forEach = function (f) { for (var i = 0; i < this.length; i++) f(this[i], i); };
if (!Array.prototype.some) Array.prototype.some = function (f) { for (var i = 0; i < this.length; i++) if (f(this[i], i)) return true; return false; };
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
var source = fso.OpenTextFile(fso.BuildPath(root, "web_root\\admin\\iisd_configuration\\staff-demographics-edit.js"), 1).ReadAll();
var start = source.indexOf("function styleFacultyGroup("), open = source.indexOf("{", start), depth = 1, end = open + 1;
if (start < 0) throw new Error("Missing group styling function");
while (depth) { if (source.charAt(end) === "{") depth++; if (source.charAt(end) === "}") depth--; end++; }
eval(source.substring(start, end));
function assert(value, message) { if (!value) throw new Error(message); }
function wrap(nodes) {
  return {
    0: nodes[0], length: nodes.length,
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
WScript.Echo("Faculty group border checks passed.");
