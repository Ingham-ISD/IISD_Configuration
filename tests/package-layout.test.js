// Run with: node tests/package-layout.test.js
const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const packages = ["IISD_Configuration", "IISD_Staff_Extensions", "IISD_Student_Extensions"];
const keysByPackage = {};
const allKeys = new Set();

function read(packageName, relativePath) {
  return fs.readFileSync(path.join(root, packageName, relativePath), "utf8");
}

for (const packageName of packages) {
  assert(read(packageName, "plugin.xml").includes(`name="${packageName.replace(/_/g, " ")}"`));
  const keys = new Set();
  for (const line of read(packageName, "MessageKeys/iisd_configuration.US_en.properties").split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const key = line.slice(0, line.indexOf("="));
    assert(!allKeys.has(key), `Duplicate MessageKey: ${key}`);
    keys.add(key);
    allKeys.add(key);
  }
  keysByPackage[packageName] = keys;
}

const catalog = JSON.parse(read("IISD_Configuration", "pagecataloging/iisdConfiguration.json"));
function checkCatalog(pages) {
  for (const page of pages) {
    assert(keysByPackage.IISD_Configuration.has(page.title), `Missing catalog label: ${page.title}`);
    if (page.children) checkCatalog(page.children);
  }
}
checkCatalog(catalog.pages);

for (const [packageName, files] of [
  ["IISD_Staff_Extensions", [
    "admin/faculty/edit.iisd_configuration.content.footer.txt",
    "admin/faculty/new.iisd_configuration.content.footer.txt"
  ]],
  ["IISD_Student_Extensions", [
    "admin/students/generaldemographics.iisd_configuration.content.footer.txt",
    "admin/students/edittransfer1.iisd_configuration.content.footer.txt",
    "admin/students/emergency.iisd_configuration.content.footer.txt",
    "admin/students/district/home.iisd_configuration.content.footer.txt"
  ]]
]) {
  for (const file of files) {
    const fragment = read(packageName, `web_root/${file}`);
    for (const match of fragment.matchAll(/~\[text:(iisd_configuration\.[^\]]+)\]/g)) {
      assert(keysByPackage[packageName].has(match[1]), `${file}: missing local label ${match[1]}`);
    }
    for (const match of fragment.matchAll(/<script src="(\/admin\/iisd_configuration\/[^"?]+)/g)) {
      assert(fs.existsSync(path.join(root, "IISD_Configuration", "web_root", match[1])),
        `${file}: missing shared script ${match[1]}`);
    }
  }
}

assert(fs.existsSync(path.join(root, "IISD_Staff_Extensions/user_schema_root/U_IISD_Teachers.xml")));
assert(fs.existsSync(path.join(root, "IISD_Student_Extensions/user_schema_root/U_IISD_Students.xml")));
assert(!fs.existsSync(path.join(root, "IISD_Configuration/user_schema_root")));
console.log("Package layout checks passed.");
