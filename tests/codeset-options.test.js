// Run with: cscript //nologo tests\codeset-options.test.js
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
var cases = [
  ["title", "IISD Faculty Title", "[05]title"],
  ["dept", "IISD Faculty Dept", "[Users.U_IISD_Teachers]Department"],
  ["program", "IISD Faculty Program", "[Users.U_IISD_Teachers]Program"],
  ["sprvsr", "IISD Faculty Sprvsr", "[SchoolStaff.U_IISD_Teachers]Supervised_By"]
];
var pages = ["new", "edit"];
for (var pageIndex = 0; pageIndex < pages.length; pageIndex++) {
  var page = pages[pageIndex];
  var path = fso.BuildPath(root, "web_root\\admin\\faculty\\" + page + ".iisd_configuration.content.footer.txt");
  var content = fso.OpenTextFile(path, 1).ReadAll();
  if (content.indexOf('href="/admin/iisd_configuration/iisd-faculty-autocomplete.css"') < 0 ||
      content.indexOf("iisd-faculty-autocomplete.css?") !== -1) {
    throw new Error(page + ": the stylesheet must use the unversioned URL");
  }
  for (var i = 0; i < cases.length; i++) {
    var entry = cases[i];
    var opening = '<textarea id="iisd-faculty-code-sets-' + entry[0] + '" hidden>';
    var start = content.indexOf(opening);
    if (start < 0) throw new Error(page + ": missing options for " + entry[1]);
    var end = content.indexOf("</textarea>", start);
    if (end < 0) throw new Error(page + ": missing closing textarea for " + entry[1]);
    var options = content.substring(start + opening.length, end)
      .replace(/^\s+|\s+$/g, "");
    var expected = "~[x:codesetoptions;codetype=" + entry[1] +
      ";includeblank;value=~(" + entry[2] + ")]";
    if (options !== expected) throw new Error(page + ": incorrect options for " + entry[1]);
  }
}
WScript.Echo("CodeSet option templates passed.");
