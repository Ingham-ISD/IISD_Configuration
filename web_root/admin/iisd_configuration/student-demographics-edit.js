// Use PowerSchool's RequireJS-provided jQuery rather than assuming a global `$`.
require(["jquery"], function ($j) {
  "use strict";

  // Wait for the page DOM, then briefly defer work so PowerSchool's dynamic form is ready.
  $j(function () {
    $j("body").delay(250).queue(function (next) {
      var configValue = $j("#iisd-student-edit-config").val();
      if (typeof configValue !== "string") {
        console.warn("IISD Student Edit: configuration element was not found.");
        next();
        return;
      }

      var config;
      try {
        config = JSON.parse(configValue || "{}");
        if (!config || typeof config !== "object" || Array.isArray(config)) {
          throw new Error("Configuration must be an object.");
        }
      } catch (error) {
        console.error("IISD Student Edit: saved configuration is not valid JSON.", error);
        next();
        return;
      }

      // These extension fields are included even when no preference has been saved.
      var requiredExtensionMappings = [
        {
          orderId: "mapping-iisd-school-email",
          label: "School Email",
          field: "School_Email",
          source: "extension",
          table: "U_IISD_Students"
        },
        {
          orderId: "mapping-iisd-personal-email",
          label: "Personal Email",
          field: "Personal_Email",
          source: "extension",
          table: "U_IISD_Students"
        }
      ];
      if (!Array.isArray(config.additionalFields)) config.additionalFields = [];
      if (!Array.isArray(config.order)) config.order = [
        "Name", "LegalName", "HomeAddress", "MailingAddress", "PhoneNumbers", "Age", "AggMembership",
        "Neighborhood", "dob", "Ethnicity", "gender", "GradeLevel", "GradYear",
        "PreviousStudentId", "ssn", "StudentNumber", "OldGuardianship"
      ];
      function ensureLegalNameInOrder(order, groups) {
        if (order.indexOf("LegalName") !== -1 || order.some(function (key) {
          return typeof key === "string" && key.indexOf("field-row:LegalName:") === 0;
        }) || groups.some(function (group) {
          return group && Array.isArray(group.members) && group.members.indexOf("LegalName") !== -1;
        })) return;

        var nameIndex = order.indexOf("Name");
        if (nameIndex === -1) {
          groups.some(function (group) {
            if (!group || !Array.isArray(group.members) || group.members.indexOf("Name") === -1) return false;
            nameIndex = order.indexOf("group:" + group.groupId);
            return nameIndex !== -1;
          });
        }
        if (nameIndex === -1) {
          for (var index = 0; index < order.length; index += 1) {
            if (typeof order[index] === "string" && order[index].indexOf("field-row:Name:") === 0) {
              nameIndex = index;
              break;
            }
          }
        }
        order.splice(nameIndex === -1 ? order.length : nameIndex + 1, 0, "LegalName");
      }
      ensureLegalNameInOrder(config.order, Array.isArray(config.columnGroups) ? config.columnGroups : []);
      requiredExtensionMappings.forEach(function (required) {
        // Match case-insensitively so legacy/manual preference casing does not create duplicates.
        var existing = config.additionalFields.filter(function (mapping) {
          return mapping && mapping.source === "extension" &&
            typeof mapping.table === "string" && typeof mapping.field === "string" &&
            mapping.table.toLowerCase() === required.table.toLowerCase() &&
            mapping.field.toLowerCase() === required.field.toLowerCase();
        })[0];
        var mapping = existing || required;
        if (!existing) config.additionalFields.push(mapping);
        // Ensure required fields participate in ordering even if old preferences omit their keys.
        var orderKey = "mapping:" + mapping.orderId;
        if (config.order.indexOf(orderKey) === -1) config.order.push(orderKey);
      });

      function styleStudentGroup(rows, headers) {
        var visibleRows = rows.filter(function ($row) { return $row.css("display") !== "none"; });
        visibleRows.forEach(function ($row, rowIndex) {
          var $cells = $row.children("td, th");
          var isHeader = headers.some(function ($header) { return $header[0] === $row[0]; });
          if (!isHeader) $cells.first().css("padding-left", "2em");
          $cells.each(function (cellIndex) {
            $j(this).css({
              "border-top": (rowIndex === 0 ? "2px" : "1px") + " solid #ccc",
              "border-bottom": (rowIndex === visibleRows.length - 1 ? "2px" : "1px") + " solid #ccc",
              "border-left": (cellIndex === 0 ? "2px" : "1px") + " solid #ccc",
              "border-right": (cellIndex === $cells.length - 1 ? "2px" : "1px") + " solid #ccc"
            });
          });
        });
      }

      /**
       * Merge deployment-provided groups into the preference without overwriting user groups.
       * Invalid IDs/member row selectors are ignored so a bad defaults file cannot create unsafe selectors.
       */
      function applyDeployedColumnGroups(defaultsConfig) {
        if (!defaultsConfig || !Array.isArray(defaultsConfig.groups)) {
          console.warn("IISD Student Edit: default column-group configuration is invalid.");
          return;
        }
        defaultsConfig.groups.forEach(function (group) {
          if (!group || !Array.isArray(group.members)) return;
          group.members.forEach(function (member) {
            if (!member) return;
            var required = requiredExtensionMappings.filter(function (entry) {
              return member.fieldKey === "mapping:" + entry.orderId;
            })[0];
            if (!required) return;
            var actual = config.additionalFields.filter(function (entry) {
              return entry && entry.source === "extension" && typeof entry.table === "string" &&
                typeof entry.field === "string" && entry.table.toLowerCase() === required.table.toLowerCase() &&
                entry.field.toLowerCase() === required.field.toLowerCase();
            })[0];
            if (actual && actual.orderId) member.fieldKey = "mapping:" + actual.orderId;
          });
        });
        var groups = Array.isArray(config.columnGroups) ? config.columnGroups : [];
        var disabledGroups = Array.isArray(config.disabledDefaultGroups)
          ? config.disabledDefaultGroups
          : [];
        var order = Array.isArray(config.order) ? config.order : [];
        defaultsConfig.groups.forEach(function (defaultGroup) {
          if (!defaultGroup || typeof defaultGroup.groupId !== "string" ||
            !/^group-[A-Za-z0-9_-]+$/.test(defaultGroup.groupId) ||
            typeof defaultGroup.label !== "string" ||
            !((defaultGroup.headerMode === "existing" && defaultGroup.label.trim()) ||
              (defaultGroup.headerMode === "new" && defaultGroup.label.trim()) ||
              ((defaultGroup.headerMode === "existingId" || !defaultGroup.headerMode) &&
                typeof defaultGroup.headerRowId === "string" &&
                /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(defaultGroup.headerRowId))) ||
            !Array.isArray(defaultGroup.members) ||
            disabledGroups.indexOf(defaultGroup.groupId) !== -1) return;
          var existingGroup = groups.find(function (group) {
            return group && group.groupId === defaultGroup.groupId;
          });
          // A saved group is authoritative, including intentionally removed members.
          if (existingGroup) return;
          
          var members = [];
          var memberRowIds = {};
          defaultGroup.members.forEach(function (member) {
            if (!member || typeof member.fieldKey !== "string" ||
              groups.some(function (group) {
                return group && Array.isArray(group.members) && group.members.indexOf(member.fieldKey) !== -1;
              }) ||
              (typeof member.rowIds !== "undefined" &&
                (!Array.isArray(member.rowIds) || !member.rowIds.every(function (rowId) {
                  return typeof rowId === "string" &&
                    /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(rowId);
                }))) ||
              (typeof member.rowId !== "undefined" &&
                (typeof member.rowId !== "string" ||
                  !/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(member.rowId)))) return;
            members.push(member.fieldKey);
            if (Array.isArray(member.rowIds)) memberRowIds[member.fieldKey] = member.rowIds;
            else if (typeof member.rowId === "string") memberRowIds[member.fieldKey] = [member.rowId];
          });
          var group = {
            groupId: defaultGroup.groupId,
            label: defaultGroup.label,
            headerMode: defaultGroup.headerMode || "existingId",
            members: members,
            memberRowIds: memberRowIds,
            memberOrder: []
          };
          members.forEach(function (fieldKey) {
            var rowIds = memberRowIds[fieldKey];
            if (Array.isArray(rowIds) && rowIds.length) {
              rowIds.forEach(function (rowId) {
                group.memberOrder.push({ fieldKey: fieldKey, rowId: rowId });
              });
            } else {
              group.memberOrder.push({ fieldKey: fieldKey });
            }
          });
          if (defaultGroup.headerRowId) group.headerRowId = defaultGroup.headerRowId;
          // Replace the members with their group at the earliest prior member position;
          // when none were ordered yet, append the group instead of guessing a position.
          var memberPositions = members.map(function (member) {
            return order.indexOf(member);
          }).filter(function (index) { return index !== -1; });
          var insertAt = memberPositions.length
            ? Math.min.apply(Math, memberPositions)
            : order.length;
          order = order.filter(function (key) { return members.indexOf(key) === -1; });
          order.splice(insertAt, 0, "group:" + group.groupId);
          groups.push(group);
        });
        config.columnGroups = groups;
        config.order = order;
      }

      /**
       * Resolve configured fields/groups to rows, create explicitly requested group headers,
       * and reorder those rows.
       * Unmatched rows are left in place rather than removed from the PowerSchool form.
       */
      function applyStudentPageChanges() {
        // Row IDs are the most stable locator on the edit page; validation keys below
        // provide a fallback for page versions that render different IDs.
        var rowIds = {
          Name: "generalDemoPageTRLastFirst",
          HomeAddress: ["generalDemoPageTRStreetApt", "generalDemoPageTRCityStateZip", "generalDemoPageTRGeoCode"],
          MailingAddress: ["generalDemoPageTRMailingStreetApt", "generalDemoPageTRMailingCityStateZip", "generalDemoPageTRMailingGeoCode"],
          PhoneNumbers: ["generalDemoPageTRHomePhone", "generalDemoPageTRMobilePhone"],
          Age: "generalDemoPageTRAge",
          AggMembership: "generalDemoPageTRAGGMemDays",
          Neighborhood: "generalDemoPageTRArea",
          dob: "generalDemoPageTRDOB",
          Ethnicity: ["generalDemoPageTREthnicity", "generalDemoPageTRRace", "generalDemoPageTRSchedEthnicity"],
          gender: "generalDemoPageTRGender",
          GradeLevel: "generalDemoPageTRGradeLevel",
          GradYear: "generalDemoPageTRGradYear",
          PreviousStudentId: "generalDemoPageTRPreviousStudentId",
          ssn: "generalDemoPageTRSSN",
          StudentNumber: "generalDemoPageTRStudentNumber",
          OldGuardianship: ["generalDemoPageTRFather", "generalDemoPageTRFatherDayPhone",
            "generalDemoPageTRFatherEmployer", "generalDemoPageTRFatherHomePhone",
            "generalDemoPageTRMother", "generalDemoPageTRMotherDayPhone",
            "generalDemoPageTRMotherEmployer", "generalDemoPageTRMotherHomePhone",
            "generalDemoPageTRGuardianship", "generalDemoPageTRGuardianEmail"]
        };

        var validationKeys = {
          Name: "students.last_name",
          HomeAddress: "students.street",
          MailingAddress: "students.mailing_street",
          PhoneNumbers: "students.home_phone",
          Age: "students.age",
          AggMembership: "students.aggmembership",
          Neighborhood: "students.studentcorefields.area",
          dob: "students.dob",
          Ethnicity: "students.ethnicity",
          gender: "students.gender",
          GradeLevel: "students.grade_level",
          GradYear: "students.studentcorefields.graduation_year",
          PreviousStudentId: "students.studentcorefields.prevstudentid",
          ssn: "students.ssn",
          StudentNumber: "students.student_number",
          OldGuardianship: "students.studentcorefields.guardianship"
        };

        var mappings = Array.isArray(config.additionalFields) ? config.additionalFields : [];
        var mappingRows = {};
        var $anchorRow = $j("#generalDemoPageTRLastFirst");
        var $studentTable = $anchorRow.closest("table");
        var $studentTableBody = $anchorRow.closest("tbody");

        /** Resolve a mapping order key to its normalized saved mapping. */
        function getMappingByOrderKey(orderKey) {
          if (typeof orderKey !== "string" || orderKey.indexOf("mapping:") !== 0) return null;
          var orderId = orderKey.substring("mapping:".length);
          for (var index = 0; index < mappings.length; index += 1) {
            if (mappings[index].orderId === orderId) return mappings[index];
          }
          return null;
        }

        /** Parse a row-level group order key; reject malformed row IDs before using them as selectors. */
        function getGroupRowOrderEntry(orderKey) {
          if (typeof orderKey !== "string" || orderKey.indexOf("field-row:") !== 0) return null;
          var separator = orderKey.lastIndexOf(":");
          if (separator <= "field-row:".length) return null;
          var entry = {
            fieldKey: orderKey.substring("field-row:".length, separator),
            rowId: orderKey.substring(separator + 1)
          };
          return /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(entry.rowId) ? entry : null;
        }

        /** Resolve a group order key against the groups currently active in the preference. */
        function getGroupByOrderKey(orderKey) {
          if (typeof orderKey !== "string" || orderKey.indexOf("group:") !== 0) return null;
          var groupId = orderKey.substring("group:".length);
          var groups = Array.isArray(config.columnGroups) ? config.columnGroups : [];
          for (var index = 0; index < groups.length; index += 1) {
            if (groups[index].groupId === groupId) return groups[index];
          }
          return null;
        }

        /** Create a stable, plugin-owned row ID for each configured mapping. */
        function getMappingRowId(mapping) {
          return "iisd-field-" + mapping.orderId;
        }

        /**
         * Find the server-rendered extension row by its fragment-authored ID.
         * The field name stays in fragment markup so PowerSchool can resolve it before submission.
         */
        function getExtensionTemplate(mapping) {
          return $j("#iisdExtension_" + (mapping.table + "_" + mapping.field).toLowerCase())
            .filter("tr").first();
        }

        if ($studentTableBody.length) {
          for (var mappingIndex = 0; mappingIndex < mappings.length; mappingIndex += 1) {
            var mapping = mappings[mappingIndex];
            if (!mapping || !mapping.orderId || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(mapping.orderId) ||
              typeof mapping.field !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(mapping.field)) {
              continue;
            }
            if (mapping.source !== "student" && mapping.source !== "extension") continue;
            if (mapping.source === "extension" &&
              (typeof mapping.table !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(mapping.table))) {
              console.warn("IISD Student Edit: extension mapping has an invalid extension name:", mapping.field);
              continue;
            }

            var $newRow;
            if (mapping.source === "extension") {
              // Extension rows are complete server-rendered fragments. Move the entire row so
              // PowerSchool's translated control name and the fragment-authored cells stay intact.
              var $template = getExtensionTemplate(mapping);
              if (!$template.length) {
                console.warn("IISD Student Edit: no server-rendered extension field template exists for:", mapping.table, mapping.field);
                continue;
              }
              var $input = $template.find("input, select, textarea").first();
              var inputName = $input.attr("name");
              if (!inputName || inputName.indexOf("[") !== -1) {
                console.warn("IISD Student Edit: PowerSchool did not resolve the extension field name in its fragment:", mapping.table, mapping.field);
                continue;
              }
              var $existingInput = $studentTable.find("[name]").filter(function () {
                return ($j(this).attr("name") || "").toLowerCase() === inputName.toLowerCase();
              }).first();
              if ($existingInput.length) {
                // Reuse a control already rendered by PowerSchool rather than submitting duplicates.
                mappingRows[mapping.orderId] = $existingInput.closest("tr");
                continue;
              }
              $newRow = $template.detach().attr("id", getMappingRowId(mapping));
            } else {
              // Student mappings must refer to controls already rendered by PowerSchool.
              // Reuse and move that native row instead of synthesizing a replacement control or cells.
              var studentInputName = mapping.field;
              var $existingStudentInput = $studentTable.find("[name]").filter(function () {
                return ($j(this).attr("name") || "").toLowerCase() === studentInputName.toLowerCase();
              }).first();
              if ($existingStudentInput.length) {
                mappingRows[mapping.orderId] = $existingStudentInput.closest("tr");
                continue;
              }
              console.warn("IISD Student Demographics: no PowerSchool-rendered student field exists for mapping:", mapping.field);
              continue;
            }
            if (!$studentTableBody.length) continue;
            $studentTableBody.append($newRow);
          }
        } else if (mappings.length) {
          console.warn("IISD Student Edit: could not find a student form table for configured mappings.");
        }
        // Remove unused source rows after configured rows have been moved into the form.
        $j("#iisd-student-extension-templates").remove();

        function isHeaderRow() {
          return /(?:^|\s)headerrow(?:\s|$)/i.test($j(this).attr("class") || "");
        }

        /**
         * Resolve an order/group member key to matching table rows.
         * Prefer explicit row IDs, then plugin-created mapping IDs, known page IDs, and finally
         * PowerSchool validation keys to tolerate differences between page versions.
         */
        function getRowsByFieldName(fieldName, includeHeader, configuredRowIds) {
          if (typeof configuredRowIds === "string") configuredRowIds = [configuredRowIds];
          if (Array.isArray(configuredRowIds) && configuredRowIds.length) {
            var configuredRows = [];
            configuredRowIds.forEach(function (rowId) {
              if (typeof rowId !== "string" || !/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(rowId)) return;
              var $rows = $j("#" + rowId + ", tr[id$='" + rowId + "']").filter("tr");
              $rows.each(function () {
                var $row = $j(this);
                if (!configuredRows.some(function (existingRow) {
                  return existingRow[0] === $row[0];
                })) configuredRows.push($row);
              });
            });
            return configuredRows;
          }
          var mapping = getMappingByOrderKey(fieldName);
          if (mapping) {
            if (mappingRows[mapping.orderId] && mappingRows[mapping.orderId].length) {
              return [mappingRows[mapping.orderId]];
            }
            var rowId = getMappingRowId(mapping);
            var $mappingRow = $j("#" + rowId);
            return $mappingRow.length ? [$mappingRow] : [];
          }

          var knownRows = [];
          var groupHeaders = {
            HomeAddress: "Home Address",
            MailingAddress: "Mailing Address - Copy From Home Address",
            PhoneNumbers: "Phone Numbers",
            Ethnicity: "Federal Ethnicity and Race"
          };
          if (groupHeaders[fieldName]) {
            if (includeHeader !== false) {
              $j("tr").filter(isHeaderRow).filter(function () {
                return $j(this).text().replace(/\s+/g, " ").trim() === groupHeaders[fieldName];
              }).each(function () {
                knownRows.push($j(this));
              });
            }
          }

          var knownRowIds = rowIds[fieldName];
          if (knownRowIds) {
            if (typeof knownRowIds === "string") knownRowIds = [knownRowIds];
            for (var knownIndex = 0; knownIndex < knownRowIds.length; knownIndex += 1) {
              var $knownRow = $j("#" + knownRowIds[knownIndex]);
              if ($knownRow.length) knownRows.push($knownRow);
            }
          }
          var fallbackSelectors = {
            LegalName: "#legalLastName",
            HomeAddress: "#homeAddressSelect", MailingAddress: "#mailingAddressSelect",
            PhoneNumbers: "#phoneNumbersSelect", OldGuardianship: "#guardianshipSelect",
            Ethnicity: "#ethnicitySelect"
          };
          if (fallbackSelectors[fieldName]) {
            var $fallback = $j(fallbackSelectors[fieldName]).closest("tr");
            if ($fallback.length && !knownRows.some(function (row) { return row[0] === $fallback[0]; })) {
              knownRows.push($fallback);
            }
          }
          if (knownRows.length) return knownRows;

          var result = $j();
          var validationKey = validationKeys[fieldName];
          $j("input, select, textarea").each(function () {
            var $control = $j(this);
            if ($control.attr("name") === fieldName || $control.attr("id") === fieldName) {
              result = $control.closest("tr");
            }

            var validationData = $control.attr("data-validation");
            if (!result.length && validationKey && validationData) {
              try {
                var validation = JSON.parse(validationData);
                if (validation.key === validationKey) result = $control.closest("tr");
              } catch (error) {
                console.warn("IISD Student Edit: could not read a student field validation key.", error);
              }
            }
            if (result.length) return false;
          });
          return result.length ? [result] : [];
        }

        /** Lock controls without disabling them, so PowerSchool still receives their values. */
        function setRowsReadOnly(rows) {
          rows.forEach(function ($row) {
            var $controls = $row.filter("input, select, textarea")
              .add($row.find("input, select, textarea"));
            var snapshots = [];
            $controls.each(function () {
              var $control = $j(this);
              var controlType = ($control.attr("type") || ($control.is("input") ? "text" : "")).toLowerCase();
              if ($control.is("input") &&
                ["hidden", "button", "submit", "reset", "image"].indexOf(controlType) !== -1) return;
              var supportsReadOnly = $control.is("textarea") ||
                ($control.is("input") && [
                  "text", "search", "url", "tel", "email", "password",
                  "date", "month", "week", "time", "datetime-local", "number"
                ].indexOf(controlType) !== -1);
              snapshots.push({
                element: this,
                value: $control.val(),
                checked: $control.prop("checked")
              });
              $control.prop("readOnly", true).attr("aria-readonly", "true");
              if (supportsReadOnly) return;
              $control.on("mousedown.iisdStudentReadonly keydown.iisdStudentReadonly", function (event) {
                if (event.type === "keydown" && event.which === 9) return;
                event.preventDefault();
                if (event.type === "mousedown") $control.trigger("focus");
              });
              $control.on("change.iisdStudentReadonly", function () {
                snapshots.forEach(function (snapshot) {
                  $j(snapshot.element)
                    .val(snapshot.value)
                    .prop("checked", snapshot.checked);
                });
              });
            });
          });
        }

        function applyFieldAccess(fieldKeys, hidden) {
          if (!Array.isArray(fieldKeys)) return;
          fieldKeys.forEach(function (fieldKey) {
            if (typeof fieldKey !== "string") return;
            var rowEntry = getGroupRowOrderEntry(fieldKey);
            var mapping = getMappingByOrderKey(rowEntry ? rowEntry.fieldKey : fieldKey);
            if (mapping && mapping.source === "table") return;
            var rows = rowEntry
              ? getRowsByFieldName(rowEntry.fieldKey, false, [rowEntry.rowId])
              : getRowsByFieldName(fieldKey, !hidden);
            if (!rows.length) {
              console.warn("IISD Student Edit: configured " + (hidden ? "hidden" : "read-only") +
                " field was not found:", fieldKey);
              return;
            }
            if (hidden) {
              rows.forEach(function ($row) { $row.hide(); });
            } else {
              setRowsReadOnly(rows);
            }
          });
        }
        applyFieldAccess(config.readOnlyFields, false);
        applyFieldAccess(config.hiddenFields, true);

        var groupHeaderStates = [];
        function recordGroupHeaderVisibility(headers, members) {
          var allHidden = members.length > 0 && members.every(function ($row) {
            return $row.css("display") === "none";
          });
          headers.forEach(function ($header) {
            var state = groupHeaderStates.filter(function (entry) {
              return entry.row[0] === $header[0];
            })[0];
            if (state) {
              state.allHidden = state.allHidden && allHidden;
            } else {
              groupHeaderStates.push({ row: $header, allHidden: allHidden });
            }
          });
        }

        function hideFullyHiddenGroupHeaders() {
          groupHeaderStates.forEach(function (state) {
            if (state.allHidden) state.row.hide();
          });
        }

        /**
         * Collect a group's header and member rows in configured order, avoiding duplicate rows.
         * Only a group explicitly configured with headerMode "new" may create a header row/cell;
         * all student field rows remain existing, complete rows from PowerSchool or the fragments.
         */
        function getRowsForColumnGroup(group) {
          var groupRows = [];
          if (!group || typeof group.groupId !== "string" ||
            !/^[A-Za-z][A-Za-z0-9_-]*$/.test(group.groupId) ||
            typeof group.label !== "string" || !Array.isArray(group.members)) {
            return groupRows;
          }

          if (group.headerMode === "existingId" &&
            typeof group.headerRowId === "string" &&
            /^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(group.headerRowId)) {
            var $headerById = $j("#" + group.headerRowId).filter("tr");
            if ($headerById.length) groupRows.push($headerById);
            else console.warn("IISD Student Edit: configured header row ID was not found:", group.headerRowId);
          } else if (group.headerMode === "existing") {
            $j("tr").filter(isHeaderRow).filter(function () {
              return $j(this).text().replace(/\s+/g, " ").trim() === group.label.trim();
            }).each(function () {
              groupRows.push($j(this));
            });
            if (!groupRows.length) {
              console.warn("IISD Student Edit: no existing header row matched the column-group label:", group.label);
            }
          } else if (group.headerMode === "new") {
            var generatedHeaderId = "iisdStudentEditHeader_" + group.groupId;
            var $generatedHeader = $studentTableBody.find("#" + generatedHeaderId).filter("tr").first();
            if (!$generatedHeader.length) {
              // Header markup is the sole row/cell exception: it is generated only for an
              // administrator-selected new group. Derive the span from an existing form row,
              // and use .text() so the configured label is rendered as text, not markup.
              var columnCount = 0;
              $studentTableBody.children("tr").not(isHeaderRow).first().children("td, th").each(function () {
                var span = parseInt($j(this).attr("colspan"), 10);
                columnCount += span > 0 ? span : 1;
              });
              if (!columnCount) columnCount = 2;
              $generatedHeader = $j("<tr>")
                .attr("id", generatedHeaderId)
                .addClass("headerrow iisd-student-edit-generated-header")
                .append($j("<td>").attr("colspan", columnCount).addClass("bold").text(group.label));
              $studentTableBody.append($generatedHeader);
            }
            groupRows.push($generatedHeader);
          } else {
            console.warn("IISD Student Edit: column group has an unsupported header mode:", group.label);
          }

          var headerRows = groupRows.slice();
          var resolvedMembers = [];
          var orderedMembers = Array.isArray(group.memberOrder) && group.memberOrder.length
            ? group.memberOrder
            : group.members.map(function (memberKey) {
              return { fieldKey: memberKey };
            });
          for (var memberIndex = 0; memberIndex < orderedMembers.length; memberIndex += 1) {
            var member = orderedMembers[memberIndex];
            if (!member || typeof member.fieldKey !== "string") continue;
            var memberRowIds = typeof member.rowId === "string"
              ? [member.rowId]
              : group.memberRowIds && group.memberRowIds[member.fieldKey];
            var memberRows = getRowsByFieldName(member.fieldKey, false, memberRowIds);
            for (var rowIndex = 0; rowIndex < memberRows.length; rowIndex += 1) {
              resolvedMembers.push(memberRows[rowIndex]);
              if (!groupRows.some(function (existingRow) {
                return existingRow[0] === memberRows[rowIndex][0];
              })) {
                groupRows.push(memberRows[rowIndex]);
                var $memberRow = $j(memberRows[rowIndex]);
                $memberRow.addClass("iisd-group-member");
              }
            }
          }
          styleStudentGroup(groupRows, headerRows);
          recordGroupHeaderVisibility(headerRows, resolvedMembers);
          return groupRows;
        }

        if (Array.isArray(config.order)) {
          // Resolve every configured key first; the same row can be referenced by both a group
          // and a field key, so collect each DOM row only once.
          var orderedRows = [];
          for (var orderIndex = 0; orderIndex < config.order.length; orderIndex += 1) {
            var fieldName = config.order[orderIndex];
            var columnGroup = getGroupByOrderKey(fieldName);
            var rowEntry = getGroupRowOrderEntry(fieldName);
            var fieldRows = columnGroup
              ? getRowsForColumnGroup(columnGroup)
              : rowEntry
                ? getRowsByFieldName(rowEntry.fieldKey, false, [rowEntry.rowId])
                : getRowsByFieldName(fieldName);
            for (var fieldRowIndex = 0; fieldRowIndex < fieldRows.length; fieldRowIndex += 1) {
              var $row = fieldRows[fieldRowIndex];
              var alreadyAdded = false;
              for (var rowIndex = 0; rowIndex < orderedRows.length; rowIndex += 1) {
                if (orderedRows[rowIndex].row[0] === $row[0]) {
                  alreadyAdded = true;
                  break;
                }
              }
              if (!alreadyAdded) {
                orderedRows.push({ field: fieldName, row: $row });
              }
            }
          }

          hideFullyHiddenGroupHeaders();

          if (orderedRows.length) {
            // Only reorder rows sharing the first row's tbody; moving rows across tables would
            // break page structure and could detach unrelated PowerSchool controls.
            var $parent = orderedRows[0].row.parent();
            var sameParentRows = [];
            for (var parentIndex = 0; parentIndex < orderedRows.length; parentIndex += 1) {
              if (orderedRows[parentIndex].row.parent().is($parent)) {
                sameParentRows.push(orderedRows[parentIndex]);
              }
            }
            orderedRows = sameParentRows;

            // Keep the first matched row in place, then position each following existing row
            // directly after the previous row using their IDs. This preserves complete rows.
            for (var orderRowIndex = 0; orderRowIndex < orderedRows.length; orderRowIndex += 1) {
              if (!orderedRows[orderRowIndex].row.attr("id")) {
                orderedRows[orderRowIndex].row.attr("id", "iisdStudentEditOrderRow" + orderRowIndex);
              }
            }
            for (var moveIndex = 1; moveIndex < orderedRows.length; moveIndex += 1) {
              var previousRowId = orderedRows[moveIndex - 1].row.attr("id");
              var currentRowId = orderedRows[moveIndex].row.attr("id");
              var $previousRow = $j("#" + previousRowId);
              var $currentRow = $j("#" + currentRowId);
              if ($previousRow.length && $currentRow.length) {
                $previousRow.after($currentRow);
              }
            }

            var orderedFieldNames = orderedRows.map(function (entry) { return entry.field; });
            console.info("IISD Student Edit: ordered matching student fields:", orderedFieldNames.join(", "));
          } else {
            console.warn("IISD Student Edit: no configured student fields matched this page.");
          }
        }

        for (var relatedIndex = 0; relatedIndex < mappings.length; relatedIndex += 1) {
          var relatedMapping = mappings[relatedIndex];
          if (relatedMapping && relatedMapping.source === "table") {
            // Related tables remain metadata-only until a district-specific binding is implemented.
            console.info("IISD Student Edit: mapping requires a district-specific data binding and is not rendered:", relatedMapping.field);
          }
        }

      }

      // Load deployment defaults before resolving order keys so newly merged groups are visible.
      // Always apply the page changes: if the defaults request fails, saved configuration still works.
      $j.getJSON("/admin/iisd_configuration/default-column-groups-student-demographics.json?v=26.12.108")
        .done(applyDeployedColumnGroups)
        .fail(function () {
          console.warn("IISD Student Edit: default column-group configuration could not be loaded.");
        })
        .always(function () {
          applyStudentPageChanges();
          next();
        });
    });
  });
});
