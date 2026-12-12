// Run with: cscript //nologo tests\template-cleanup.test.js
if (!Array.isArray) Array.isArray = function (value) {
  return Object.prototype.toString.call(value) === "[object Array]";
};
if (!Array.prototype.forEach) Array.prototype.forEach = function (callback) {
  for (var i = 0; i < this.length; i++) callback(this[i], i, this);
};
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
function source(path) { return fso.OpenTextFile(fso.BuildPath(root, path), 1).ReadAll(); }
function assert(value, message) { if (!value) throw new Error(message); }

function fixture(legacyId) {
  var document = new ActiveXObject("Msxml2.DOMDocument.6.0");
  assert(document.loadXML('<html><body><table><tbody id="form"><tr id="moved"/></tbody></table>' +
    '<table class="iisd-extension-templates"><tbody><tr id="header"/></tbody></table>' +
    '<table class="other iisd-extension-templates"><tbody><tr id="unused"/></tbody></table>' +
    '<table id="' + legacyId + '"><tbody><tr id="legacy-header"/></tbody></table>' +
    '<table id="unrelated"/></body></html>'), "Invalid fixture");
  function byId(id) { return document.selectSingleNode('//*[@id="' + id + '"]'); }
  function matches(node, selector) {
    var parts = selector.split(",");
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].replace(/^\s+|\s+$/g, "");
      if (part.charAt(0) === "." &&
        (" " + (node.getAttribute("class") || "") + " ").indexOf(" " + part.substring(1) + " ") !== -1) return true;
      var match = /^\[id='([^']+)'\]$/.exec(part);
      if (match && node.getAttribute("id") === match[1]) return true;
      if (part.charAt(0) === "#" && node.getAttribute("id") === part.substring(1)) return true;
    }
    return false;
  }
  function List(nodes) {
    this.length = nodes.length;
    for (var i = 0; i < nodes.length; i++) this[i] = nodes[i];
  }
  List.prototype.filter = function (tag) {
    var result = [];
    for (var i = 0; i < this.length; i++) if (this[i].nodeName === tag) result.push(this[i]);
    return new List(result);
  };
  List.prototype.first = function () { return new List(this.length ? [this[0]] : []); };
  List.prototype.closest = function (selector) {
    var node = this[0];
    while (node && node.nodeType === 1) {
      if (matches(node, selector)) return new List([node]);
      node = node.parentNode;
    }
    return new List([]);
  };
  List.prototype.detach = function () {
    for (var i = 0; i < this.length; i++) this[i].parentNode.removeChild(this[i]);
    return this;
  };
  List.prototype.remove = function () { return this.detach(); };
  List.prototype.append = function (other) {
    for (var i = 0; i < other.length; i++) this[0].appendChild(other[i]);
    return this;
  };
  function jquery(selector) {
    var nodes = document.getElementsByTagName("*"), result = [];
    for (var i = 0; i < nodes.length; i++) {
      if (matches(nodes.item(i), selector)) result.push(nodes.item(i));
    }
    return new List(result);
  }
  return { document: document, byId: byId, jquery: jquery, form: new List([byId("form")]) };
}

var student = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\student-edit.js");
var start = student.indexOf('var templateSelector = ');
var end = student.indexOf('$j(templateSelector).remove();', start);
assert(start !== -1 && end !== -1, "Student template cleanup block is missing");
var cleanup = student.substring(start, end + '$j(templateSelector).remove();'.length);
var studentFixture = fixture("iisd-student-extension-templates");
new Function("$j", "$studentTableBody", "config", cleanup)(studentFixture.jquery, studentFixture.form, {
  columnGroups: [
    { headerMode: "existingId", headerRowId: "header" },
    { headerMode: "existingId", headerRowId: "legacy-header" }
  ]
});
assert(studentFixture.byId("header").parentNode === studentFixture.byId("form") &&
  studentFixture.byId("moved").parentNode === studentFixture.byId("form"),
  "Configured headers and already moved rows must survive cleanup");
assert(!studentFixture.byId("unused") &&
  studentFixture.document.selectNodes("//table[contains(concat(' ', @class, ' '), ' iisd-extension-templates ')]").length === 0 &&
  studentFixture.byId("legacy-header") && studentFixture.byId("unrelated"),
  "Remove all class-only student templates, but not unrelated or legacy-ID-only tables");

var staff = source("IISD_Configuration\\web_root\\admin\\iisd_configuration\\scripts\\staff-edit.js");
var statement = /\$j\("\.iisd-extension-templates"\)\.remove\(\);/.exec(staff);
assert(statement, "Faculty template cleanup is missing");
var staffFixture = fixture("iisd-faculty-extension-templates");
new Function("$j", statement[0])(staffFixture.jquery);
assert(staffFixture.document.selectNodes("//table[contains(concat(' ', @class, ' '), ' iisd-extension-templates ')]").length === 0 &&
  staffFixture.byId("legacy-header") && staffFixture.byId("moved") && staffFixture.byId("unrelated"),
  "Remove all class-only faculty templates without removing moved rows or unrelated tables");

[
  "IISD_Student_Extensions\\web_root\\admin\\students\\generaldemographics.iisd_student_extensions.content.footer.txt",
  "IISD_Student_Extensions\\web_root\\admin\\students\\emergency.iisd_student_extensions.content.footer.txt",
  "IISD_Student_Extensions\\web_root\\admin\\students\\edittransfer1.iisd_student_extensions.content.footer.txt",
  "IISD_Staff_Extensions\\web_root\\admin\\faculty\\edit.iisd_staff_extensions.content.footer.txt",
  "IISD_Staff_Extensions\\web_root\\admin\\faculty\\new.iisd_staff_extensions.content.footer.txt",
  "TSDMedical\\web_root\\admin\\students\\emergency.tsd_medical.content.footer.txt"
].forEach(function (path) {
  var markup = source(path);
  assert(/<table\b[^>]*class="[^"]*\biisd-extension-templates\b/.test(markup),
    "Missing shared template class: " + path);
  assert(!/<table\b[^>]*\bid=/.test(markup), "Template table must not need an ID: " + path);
});
WScript.Echo("Template cleanup checks passed.");
