window.IISDRegistrations = (function () {
  "use strict";

  var directory = "/admin/iisd_configuration/registrations/";
  var filenamePattern = /^registration_[A-Za-z0-9_-]+\.json$/;
  var identifierPattern = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
  var fieldIdPattern = /^[A-Za-z][A-Za-z0-9_.-]{0,127}$/;
  var rowPattern = /^[A-Za-z][A-Za-z0-9_-]{0,159}$/;
  var pagePaths = {
    "staff-new": true, "staff-edit": true, "student-demographics": true,
    "student-transfer": true, "student-emergency": true
  };

  function key(field) {
    return (field.source || "extension").toLowerCase() + ":" +
      ((field.table || "").toLowerCase()) + ":" + field.field.toLowerCase();
  }

  function validateManifest(manifest, filename) {
    if (!manifest || manifest.version !== 1 || typeof manifest.plugin !== "string" ||
      filename !== "registration_" + manifest.plugin + ".json" ||
      !manifest.pages || typeof manifest.pages !== "object" || Array.isArray(manifest.pages) ||
      !Array.isArray(manifest.fields)) throw new Error("Invalid registration structure.");
    Object.keys(manifest.pages).forEach(function (page) {
      if (!Object.prototype.hasOwnProperty.call(pagePaths, page) ||
        typeof manifest.pages[page] !== "string" ||
        !/^\/[A-Za-z0-9_./-]+\.txt$/.test(manifest.pages[page]) ||
        manifest.pages[page].indexOf("..") !== -1 || manifest.pages[page].indexOf("//") !== -1) {
        throw new Error("Invalid page fragment: " + page);
      }
    });
    manifest.fields.forEach(function (field) {
      if (!field || typeof field.id !== "string" || !fieldIdPattern.test(field.id) ||
        typeof field.label !== "string" || !field.label.trim() || field.label.length > 200 ||
        typeof field.field !== "string" || !identifierPattern.test(field.field) ||
        typeof field.coreTable !== "string" || !identifierPattern.test(field.coreTable) ||
        (field.source !== "extension" && field.source !== "student") ||
        !field.rows || typeof field.rows !== "object" || Array.isArray(field.rows) ||
        !Object.keys(field.rows).length) throw new Error("Invalid field registration.");
      if (field.source === "extension" &&
        (typeof field.table !== "string" || !identifierPattern.test(field.table) ||
          typeof field.dbTableName !== "string" || !identifierPattern.test(field.dbTableName))) {
        throw new Error("Invalid extension identifiers: " + field.id);
      }
      if (field.alternateCoreTable &&
        (typeof field.alternateCoreTable !== "string" || !identifierPattern.test(field.alternateCoreTable))) {
        throw new Error("Invalid alternate core table: " + field.id);
      }
      Object.keys(field.rows).forEach(function (page) {
        var row = field.rows[page];
        if (!Object.prototype.hasOwnProperty.call(manifest.pages, page) ||
          typeof row !== "string" || !rowPattern.test(row)) {
          throw new Error("Invalid row for " + field.id + " on " + page);
        }
      });
    });
  }

  function expectedRow(field) {
    if (field.source === "extension") return "iisdExtension_" + (field.table + "_" + field.field).toLowerCase();
    var name = field.field.toLowerCase();
    if (name === "balance1") name = "lunchbalance";
    if (name === "attendance_letter") name = "attendancelettersent";
    return "iisdStudent_" + name;
  }

  function merge(manifests, page, definition, savedMappings) {
    var errors = [];
    var knownIds = Object.create(null);
    var registered = Object.create(null);
    var claimedRows = Object.create(null);
    var studentFields = definition.studentFields || [];
    var extensionFields = definition.extensionFields;
    var known = Object.create(null);
    var standard = Object.create(null);
    definition.fields.forEach(function (field) { standard[field[0].toLowerCase()] = true; });
    studentFields.concat(extensionFields).forEach(function (field) {
      known[key(field)] = field;
      claimedRows[expectedRow(field).toLowerCase()] = key(field);
    });

    manifests.forEach(function (entry) {
      var manifest = entry.data;
      try {
        validateManifest(manifest, entry.filename);
      } catch (error) {
        errors.push(entry.filename + ": " + error.message);
        return;
      }
      manifest.fields.forEach(function (field) {
        var id = field.id.toLowerCase();
        var fieldKey = key(field);
        var duplicate = knownIds[id] || registered[fieldKey];
        if (duplicate) {
          errors.push(entry.filename + ": duplicate registration " + field.id + ".");
          return;
        }
        knownIds[id] = true;
        registered[fieldKey] = true;
        if (!field.rows[page]) return;
        if (page === "staff-edit" &&
          (!field.rows["staff-new"] || field.rows["staff-new"] !== expectedRow(field))) {
          errors.push(field.id + ": faculty create row is missing or incompatible.");
          return;
        }
        if (field.source === "student" && page.indexOf("staff-") === 0) {
          errors.push(field.id + ": student fields are not supported on faculty pages.");
          return;
        }
        if (field.rows[page] !== expectedRow(field)) {
          errors.push(field.id + ": row ID does not match the runtime template convention.");
          return;
        }
        var rowKey = field.rows[page].toLowerCase();
        if (claimedRows[rowKey] && claimedRows[rowKey] !== fieldKey) {
          errors.push(field.id + ": duplicate row ID " + field.rows[page] + ".");
          return;
        }
        claimedRows[rowKey] = fieldKey;
        var existing = known[fieldKey];
        if (!existing && field.source === "extension") {
          existing = extensionFields.filter(function (candidate) {
            return candidate.field.toLowerCase() === field.field.toLowerCase() &&
              (candidate.dbTableName.toLowerCase() === field.table.toLowerCase() ||
                candidate.table.toLowerCase() === field.dbTableName.toLowerCase());
          })[0];
        }
        if (existing) {
          if (existing.coreTable.toLowerCase() !== field.coreTable.toLowerCase() ||
            (field.source === "extension" && existing.dbTableName.toLowerCase() !== field.dbTableName.toLowerCase())) {
            errors.push(field.id + ": conflicts with an existing catalog field.");
          }
          return;
        }
        if (field.source === "student" && standard[field.field.toLowerCase()]) {
          errors.push(field.id + ": duplicates a standard field.");
          return;
        }
        var conflictingMapping = savedMappings.some(function (mapping) {
          if (!mapping || typeof mapping.field !== "string" || mapping.source !== field.source ||
            mapping.field.toLowerCase() !== field.field.toLowerCase()) return false;
          if (field.source === "extension" && (typeof mapping.table !== "string" ||
            (mapping.table.toLowerCase() !== field.table.toLowerCase() &&
              mapping.table.toLowerCase() !== field.dbTableName.toLowerCase()))) return false;
          return typeof mapping.coreTable === "string" && mapping.coreTable &&
            mapping.coreTable.toLowerCase() !== field.coreTable.toLowerCase();
        });
        if (conflictingMapping) {
          errors.push(field.id + ": conflicts with a saved mapping.");
          return;
        }
        var catalogField = {
          label: field.label, field: field.field, source: field.source,
          table: field.table || "", dbTableName: field.dbTableName || "",
          coreTable: field.coreTable, alternateCoreTable: field.alternateCoreTable || ""
        };
        (field.source === "student" ? studentFields : extensionFields).push(catalogField);
        known[fieldKey] = catalogField;
      });
    });
    return errors;
  }

  function load($j, page, definition, savedMappings, complete) {
    var errors = [];
    function report(message) {
      errors.push(message);
      console.warn("IISD Registrations: " + message);
    }
    $j.ajax({ url: directory + "index.json", dataType: "json", cache: false })
      .done(function (index) {
        if (!index || index.version !== 1 || !Array.isArray(index.files) ||
          index.files.some(function (name) { return typeof name !== "string" || !filenamePattern.test(name); })) {
          report("Registration index is invalid.");
          complete(errors);
          return;
        }
        var filenames = [];
        index.files.forEach(function (name) {
          if (filenames.indexOf(name) !== -1) report("Duplicate filename in registration index: " + name);
          else filenames.push(name);
        });
        var manifests = new Array(filenames.length);
        var remaining = filenames.length;
        function finish() {
          merge(manifests.filter(function (entry) { return !!entry; }), page, definition, savedMappings)
            .forEach(report);
          complete(errors);
        }
        if (!remaining) { finish(); return; }
        filenames.forEach(function (name, index) {
          $j.ajax({ url: directory + name, dataType: "json", cache: false })
            .done(function (data) { manifests[index] = { filename: name, data: data }; })
            .fail(function () { report("Could not load " + name + "; check that its plugin is installed and enabled."); })
            .always(function () { remaining -= 1; if (!remaining) finish(); });
        });
      })
      .fail(function () {
        report("Registration index could not be loaded.");
        complete(errors);
      });
  }

  return { load: load, merge: merge };
}());
