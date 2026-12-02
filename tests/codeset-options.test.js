// Run with: cscript //nologo tests\codeset-options.test.js
var fso = new ActiveXObject("Scripting.FileSystemObject");
var root = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName));
var cases = [
  ['data-code-set="IISD Faculty Title"', "IISD Faculty Title", "[05]title"],
  ['name="[Users.U_IISD_Teachers]Department"', "IISD Faculty Dept", "[Users.U_IISD_Teachers]Department"],
  ['name="[Users.U_IISD_Teachers]Program"', "IISD Faculty Program", "[Users.U_IISD_Teachers]Program"],
  ['name="[SchoolStaff.U_IISD_Teachers]Supervised_By"', "IISD Faculty Sprvsr", "[SchoolStaff.U_IISD_Teachers]Supervised_By"]
];
var pages = ["new", "edit"];
for (var pageIndex = 0; pageIndex < pages.length; pageIndex++) {
  var page = pages[pageIndex];
  var path = fso.BuildPath(root, "web_root\\admin\\faculty\\" + page + ".iisd_configuration.content.footer.txt");
  var content = fso.OpenTextFile(path, 1).ReadAll();
  for (var i = 0; i < cases.length; i++) {
    var entry = cases[i];
    var start = content.indexOf("<select " + entry[0] + ">");
    if (start < 0) throw new Error(page + ": missing select for " + entry[1]);
    var end = content.indexOf("</select>", start);
    if (end < 0) throw new Error(page + ": missing closing select for " + entry[1]);
    var options = content.substring(start + ("<select " + entry[0] + ">").length, end)
      .replace(/^\s+|\s+$/g, "");
    var expected = "~[x:codesetoptions;codetype=" + entry[1] +
      ";includeblank;value=~(" + entry[2] + ")]";
    if (options !== expected) throw new Error(page + ": incorrect options for " + entry[1]);
  }
}
WScript.Echo("CodeSet option templates passed.");
