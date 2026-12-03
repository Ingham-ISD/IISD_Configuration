// Use PowerSchool's RequireJS-provided jQuery rather than assuming a global `$`.
require(["jquery"], function ($j) {
  "use strict";

  // Wait for the page DOM, then briefly defer work so PowerSchool's dynamic form is ready.
  $j(function () {
    $j("body").delay(250).queue(function (next) {
      var configValue = $j("#iisd-faculty-edit-config").val();
      if (typeof configValue !== "string") {
        console.warn("IISD Faculty Edit: configuration element was not found.");
        next();
        return;
      }

      var config;
      try {
        config = JSON.parse(configValue || "{}");
      } catch (error) {
        console.error("IISD Faculty Edit: saved configuration is not valid JSON.", error);
        next();
        return;
      }

      // These controls are part of the faculty form contract, even for preferences saved
      // before the mappings existed. Their names are still resolved by server-rendered templates.
      var requiredExtensionMappings = [
        {
          orderId: "mapping-iisd-department",
          label: "Department",
          field: "Department",
          source: "extension",
          table: "U_IISD_Teachers"
        },
        {
          orderId: "mapping-iisd-program",
          label: "Program",
          field: "Program",
          source: "extension",
          table: "U_IISD_Teachers"
        },
        {
          orderId: "mapping-iisd-supervised-by",
          label: "Supervised By",
          field: "Supervised_By",
          source: "extension",
          table: "U_IISD_Teachers"
        },
        {
          orderId: "mapping-iisd-mobile-phone",
          label: "Mobile Phone",
          field: "mobile_phone",
          source: "extension",
          table: "U_IISD_Teachers"
        },
        {
          orderId: "mapping-iisd-mobile-carrier",
          label: "Mobile Carrier",
          field: "mobile_carrier",
          source: "extension",
          table: "U_IISD_Teachers"
        }
      ];
      if (!Array.isArray(config.additionalFields)) config.additionalFields = [];
      if (!Array.isArray(config.order)) config.order = [];
      // Older preferences stored each extendedTable dbTableName instead of the schema
      // extensionname. Normalize those known fields so their ID-addressed fragment rows match.
      config.additionalFields.forEach(function (mapping) {
        if (!mapping || mapping.source !== "extension" || typeof mapping.table !== "string") return;
        var oldTableName = mapping.table.toLowerCase();
        if (oldTableName === "u_iisd_users" || oldTableName === "u_iisd_schoolstaff" ||
          oldTableName === "u_iisd_teachers") {
          mapping.table = "U_IISD_Teachers";
        }
      });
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
        else {
          // Update the orderId to match the required one so group members can find it
          existing.orderId = required.orderId;
        }
        // Ensure required fields participate in ordering even if old preferences omit their keys.
        var orderKey = "mapping:" + mapping.orderId;
        if (config.order.indexOf(orderKey) === -1) config.order.push(orderKey);
      });

      /**
       * Merge deployment-provided groups into the preference without overwriting user groups.
       * Invalid IDs/member row selectors are ignored so a bad defaults file cannot create unsafe selectors.
       */
      function applyDeployedColumnGroups(defaultsConfig) {
        if (!defaultsConfig || !Array.isArray(defaultsConfig.groups)) {
          console.warn("IISD Faculty Edit: default column-group configuration is invalid.");
          return;
        }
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
          // If the group already exists, merge default members into it
          if (existingGroup) {
            var existingMembers = Array.isArray(existingGroup.members) ? existingGroup.members : [];
            var memberRowIds = existingGroup.memberRowIds || {};
            defaultGroup.members.forEach(function (member) {
              if (!member || typeof member.fieldKey !== "string") return;
              if (existingMembers.indexOf(member.fieldKey) === -1) {
                existingMembers.push(member.fieldKey);
              }
              if (Array.isArray(member.rowIds)) {
                memberRowIds[member.fieldKey] = member.rowIds;
              } else if (typeof member.rowId === "string") {
                memberRowIds[member.fieldKey] = [member.rowId];
              }
            });
            existingGroup.members = existingMembers;
            existingGroup.memberRowIds = memberRowIds;
            // Rebuild memberOrder to include the new members
            var memberOrder = [];
            existingMembers.forEach(function (fieldKey) {
              var rowIds = memberRowIds[fieldKey];
              if (Array.isArray(rowIds) && rowIds.length) {
                rowIds.forEach(function (rowId) {
                  memberOrder.push({ fieldKey: fieldKey, rowId: rowId });
                });
              } else {
                memberOrder.push({ fieldKey: fieldKey });
              }
            });
            existingGroup.memberOrder = memberOrder;
            return;
          }
          
          var members = [];
          var memberRowIds = {};
          defaultGroup.members.forEach(function (member) {
            if (!member || typeof member.fieldKey !== "string" ||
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
      function applyFacultyPageChanges() {
        // Row IDs are the most stable locator on the create/edit pages; validation keys below
        // provide a fallback for page versions that render different IDs.
        var rowIds = {
          Last_Name: "editPageTRName",
          preferredname: "editPageTRPreferredName",
          email_addr: "editPageTREmail_Addr",
          title: "editPageTRTitle",
          gender: "editPageTRGender",
          Ethnicity: [
            "editPageTRFedEthnicity",
            "editPageTRRace",
            "editPageTREthnicity"
          ],
          teachernumber: "editPageTRTeacherNumber",
          homeroom: "editPageTRHomeroom",
          lunch_id: "editPageTRLunchId",
          home_phone: "editPageTRHome_Phone",
          school_phone: "editPageTRSchool_Phone",
          street: "editPageTRStreet",
          city: "editPageTRCity",
          ssn: "editPageTRSSN",
          dob: "editPageTRDOB",
          StaffStatus: "editPageTRStaffStatus"
        };

        var validationKeys = {
          Last_Name: "teachers.last_name",
          preferredname: "teachers.preferredname",
          email_addr: "teachers.email_addr",
          title: "teachers.title",
          gender: "teachers.gender",
          Ethnicity: "teachers.ethnicity",
          teachernumber: "teachers.teachernumber",
          homeroom: "teachers.homeroom",
          lunch_id: "teachers.lunch_id",
          home_phone: "teachers.home_phone",
          school_phone: "teachers.school_phone",
          street: "teachers.street",
          city: "teachers.city",
          ssn: "teachers.ssn",
          dob: "teachers.dob",
          StaffStatus: "teachers.staffstatus"
        };

        var mappings = Array.isArray(config.additionalFields) ? config.additionalFields : [];
        // The create and edit pages have different form wrappers, so try their known containers
        // before falling back to the table containing the Title row.
        var $facultyTable = $j("#staffCreateForm .box-round table").first();
        if (!$facultyTable.length) $facultyTable = $j("#editPageTRTitle").closest("table");
        if (!$facultyTable.length) $facultyTable = $j(".box-round table").first();
        var $facultyTableBody = $facultyTable.find("tbody").first();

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

        /** Return the CodeSet used by the three extension fields that are dropdowns. */
        function getMappingCodeSet(mapping) {
          if (!mapping || mapping.source !== "extension") return "";
          if (mapping.table === "U_IISD_Teachers" && mapping.field.toLowerCase() === "department") {
            return "IISD Faculty Dept";
          }
          if (mapping.table === "U_IISD_Teachers" && mapping.field.toLowerCase() === "program") {
            return "IISD Faculty Program";
          }
          if (mapping.table === "U_IISD_Teachers" && mapping.field.toLowerCase() === "supervised_by") {
            return "IISD Faculty Sprvsr";
          }
          return "";
        }

        /**
         * Find the server-rendered extension row by its fragment-authored ID.
         * The field name stays in fragment markup so PowerSchool can resolve it before submission.
         */
        function getExtensionTemplate(mapping) {
          return $j("#iisdExtension_" + (mapping.table + "_" + mapping.field).toLowerCase())
            .filter("tr").first();
        }

        /**
         * Convert a control to a select using fragment-rendered CodeSet options.
         * Copy existing attributes to preserve PowerSchool validation metadata; `omitSize`
         * is used for Title because that control must not inherit the original size attribute.
         */
        function createCodeSetControl($control, codeSetName, omitSize) {
          var $select = $j("<select>");
          var attributes = $control[0] && $control[0].attributes;
          if (attributes) {
            for (var attributeIndex = 0; attributeIndex < attributes.length; attributeIndex += 1) {
              var attribute = attributes[attributeIndex];
              if (attribute.name !== "type" && attribute.name !== "value" && attribute.name !== "checked" &&
                !(omitSize && attribute.name === "size")) {
                $select.attr(attribute.name, attribute.value);
              }
            }
          }
          $select.attr("data-iisd-code-set", codeSetName);

          var currentValue = $control.val() || "";
          var codeSetSelectedValue = "";
          // Keep a blank choice even when the CodeSet has no configured values.
          var $emptyOption = $j("<option>").attr("value", "").text("(select)");
          $select.append($emptyOption);

          var $codeSet = $j("#iisd-faculty-code-sets select").filter(function () {
            return $j(this).attr("data-code-set") === codeSetName;
          }).first();
          if (!$codeSet.length) {
            console.warn("IISD Faculty Edit: CodeSet options were not found:", codeSetName);
          } else {
            $codeSet.find("option").each(function () {
              var value = $j(this).val();
              if (value === "") return;
              var $option = $j("<option>").val(value).text($j(this).text());
              if ($j(this).attr("selected")) {
                $option.attr("selected", "selected");
                codeSetSelectedValue = value;
              }
              $select.append($option);
            });
          }

          var hasCurrentValue = false;
          $select.find("option").each(function () {
            if ($j(this).val() === currentValue) hasCurrentValue = true;
          });
          if (currentValue && !hasCurrentValue) {
            // Preserve legacy stored values not yet present in the CodeSet instead of clearing them.
            $select.append($j("<option>").val(currentValue).text(currentValue));
          }
          // Prefer the live control value; use the fragment's selected CodeSet value when blank.
          $select.val(currentValue || codeSetSelectedValue);
          return $select;
        }

        // Locate Title by its stable row ID first, then use PowerSchool validation metadata
        // for page variants where the control is not nested under the expected row.
        var $titleElement = $j("#editPageTRTitle");
        var $titleControl = $titleElement.filter("input, select, textarea")
          .add($titleElement.find("input, select, textarea"))
          .first();
        if (!$titleControl.length) {
          $titleControl = $j("input, select, textarea").filter(function () {
            var validationData = $j(this).attr("data-validation");
            if (!validationData) return false;
            try {
              return JSON.parse(validationData).key === "teachers.title";
            } catch (error) {
              console.warn("IISD Faculty Edit: could not read a faculty field validation key.", error);
              return false;
            }
          }).first();
        }
        if ($titleControl.length) {
          $titleControl.replaceWith(createCodeSetControl($titleControl, "IISD Faculty Title", true));
        } else {
          console.warn("IISD Faculty Edit: could not find the Title field to apply its CodeSet.");
        }

        if ($facultyTableBody.length) {
          for (var mappingIndex = 0; mappingIndex < mappings.length; mappingIndex += 1) {
            var mapping = mappings[mappingIndex];
            if (!mapping || !mapping.orderId || !/^[A-Za-z][A-Za-z0-9_-]*$/.test(mapping.orderId) ||
              typeof mapping.field !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(mapping.field)) {
              continue;
            }
            if (mapping.source !== "teacher" && mapping.source !== "extension") continue;
            if (mapping.source === "extension" &&
              (typeof mapping.table !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(mapping.table))) {
              console.warn("IISD Faculty Edit: extension mapping has an invalid extension name:", mapping.field);
              continue;
            }

            var codeSetName = getMappingCodeSet(mapping);
            var $newRow;
            if (mapping.source === "extension") {
              // Extension rows are complete server-rendered fragments. Move the entire row so
              // PowerSchool's translated control name and the fragment-authored cells stay intact.
              var $template = getExtensionTemplate(mapping);
              if (!$template.length) {
                console.warn("IISD Faculty Edit: no server-rendered extension field template exists for:", mapping.table, mapping.field);
                continue;
              }
              var $input = $template.find("input, select, textarea").first();
              var inputName = $input.attr("name");
              if (!inputName || inputName.indexOf("[") !== -1) {
                console.warn("IISD Faculty Edit: PowerSchool did not resolve the extension field name in its fragment:", mapping.table, mapping.field);
                continue;
              }
              var $existingInput = $facultyTable.find("[name]").filter(function () {
                return ($j(this).attr("name") || "").toLowerCase() === inputName.toLowerCase();
              }).first();
              if ($existingInput.length) {
                // Reuse a control already rendered by PowerSchool rather than submitting duplicates.
                $existingInput.closest("tr").attr("id", getMappingRowId(mapping));
                continue;
              }
              $newRow = $template.detach().attr("id", getMappingRowId(mapping));
              if (codeSetName) $input.attr("data-iisd-code-set", codeSetName);
            } else {
              // Teacher mappings must refer to controls already rendered by PowerSchool.
              // Reuse and move that native row instead of synthesizing a replacement control or cells.
              var teacherInputName = mapping.field;
              var $existingTeacherInput = $facultyTable.find("[name]").filter(function () {
                return ($j(this).attr("name") || "").toLowerCase() === teacherInputName.toLowerCase();
              }).first();
              if ($existingTeacherInput.length) {
                $existingTeacherInput.closest("tr").attr("id", getMappingRowId(mapping));
                continue;
              }
              console.warn("IISD Faculty Edit: no PowerSchool-rendered teacher field exists for mapping:", mapping.field);
              continue;
            }
            if (!$facultyTableBody.length) continue;
            $facultyTableBody.append($newRow);
          }
        } else if (mappings.length) {
          console.warn("IISD Faculty Edit: could not find a faculty form table for configured mappings.");
        }
        // Remove unused source rows after configured rows have been moved into the form.
        $j("#iisd-faculty-extension-templates").remove();

        function isHeaderRow() {
          return /(?:^|\s)headerrow(?:\s|$)/i.test($j(this).attr("class") || "");
        }

        /**
         * Resolve an order/group member key to matching table rows.
         * Prefer explicit row IDs, then plugin-created mapping IDs, known page IDs, and finally
         * PowerSchool validation keys to tolerate differences between page versions.
         */
        function getRowsByFieldName(fieldName, includeEthnicityHeader, configuredRowIds) {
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
            var rowId = getMappingRowId(mapping);
            var $mappingRow = $j("#" + rowId);
            return $mappingRow.length ? [$mappingRow] : [];
          }

          var knownRows = [];
          if (fieldName === "Ethnicity") {
            // Ethnicity is a visual group made of a header and multiple controls, not one row.
            if (includeEthnicityHeader !== false) {
              $j("tr").filter(isHeaderRow).filter(function () {
                return $j(this).text().replace(/\s+/g, " ").trim() === "Federal Ethnicity and Race";
              }).each(function () {
                knownRows.push($j(this));
              });
            }

            var ethnicitySelectors = [
              "tr[id$='TRFedEthnicity']",
              "tr[id$='TRRace']",
              "tr[id$='TREthnicity']",
              "#ethnicitySelect"
            ];
            for (var selectorIndex = 0; selectorIndex < ethnicitySelectors.length; selectorIndex += 1) {
              $j(ethnicitySelectors[selectorIndex]).each(function () {
                var $element = $j(this);
                var $row = $element.is("tr") ? $element : $element.closest("tr");
                var alreadyIncluded = false;
                for (var ethnicityIndex = 0; ethnicityIndex < knownRows.length; ethnicityIndex += 1) {
                  if (knownRows[ethnicityIndex][0] === $row[0]) {
                    alreadyIncluded = true;
                    break;
                  }
                }
                if ($row.length && !alreadyIncluded) knownRows.push($row);
              });
            }
            if (knownRows.length) return knownRows;
          }

          var knownRowIds = rowIds[fieldName];
          if (knownRowIds) {
            if (typeof knownRowIds === "string") knownRowIds = [knownRowIds];
            for (var knownIndex = 0; knownIndex < knownRowIds.length; knownIndex += 1) {
              var $knownRow = $j("#" + knownRowIds[knownIndex]);
              if ($knownRow.length) knownRows.push($knownRow);
            }
            if (knownRows.length) return knownRows;
          }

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
                console.warn("IISD Faculty Edit: could not read a faculty field validation key.", error);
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
              $control.on("mousedown.iisdFacultyReadonly keydown.iisdFacultyReadonly", function (event) {
                if (event.type === "keydown" && event.which === 9) return;
                event.preventDefault();
                if (event.type === "mousedown") $control.trigger("focus");
              });
              $control.on("change.iisdFacultyReadonly", function () {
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
              console.warn("IISD Faculty Edit: configured " + (hidden ? "hidden" : "read-only") +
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
         * all faculty field rows remain existing, complete rows from PowerSchool or the fragments.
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
            else console.warn("IISD Faculty Edit: configured header row ID was not found:", group.headerRowId);
          } else if (group.headerMode === "existing") {
            $j("tr").filter(isHeaderRow).filter(function () {
              return $j(this).text().replace(/\s+/g, " ").trim() === group.label.trim();
            }).each(function () {
              groupRows.push($j(this));
            });
            if (!groupRows.length) {
              console.warn("IISD Faculty Edit: no existing header row matched the column-group label:", group.label);
            }
          } else if (group.headerMode === "new") {
            var generatedHeaderId = "iisdFacultyEditHeader_" + group.groupId;
            var $generatedHeader = $facultyTableBody.find("#" + generatedHeaderId).filter("tr").first();
            if (!$generatedHeader.length) {
              // Header markup is the sole row/cell exception: it is generated only for an
              // administrator-selected new group. Derive the span from an existing form row,
              // and use .text() so the configured label is rendered as text, not markup.
              var columnCount = 0;
              $facultyTableBody.children("tr").not(isHeaderRow).first().children("td, th").each(function () {
                var span = parseInt($j(this).attr("colspan"), 10);
                columnCount += span > 0 ? span : 1;
              });
              if (!columnCount) columnCount = 2;
              $generatedHeader = $j("<tr>")
                .attr("id", generatedHeaderId)
                .addClass("headerrow iisd-faculty-edit-generated-header")
                .append($j("<td>").attr("colspan", columnCount).addClass("bold").text(group.label));
              $facultyTableBody.append($generatedHeader);
            }
            groupRows.push($generatedHeader);
          } else {
            console.warn("IISD Faculty Edit: column group has an unsupported header mode:", group.label);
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
                var isFirstMember = resolvedMembers.length === 1;
                var isLastMember = rowIndex === memberRows.length - 1 && memberIndex === orderedMembers.length - 1;
                
                // Add class to identify group members
                $memberRow.addClass("iisd-group-member");
                
                // Add indent styling to the first column of group member rows
                $memberRow.find("td, th").first().css("padding-left", "2em");
                
                // Add borders to create a box effect around the group
                $memberRow.find("td, th").each(function (cellIndex) {
                  var $cell = $j(this);
                  var borderStyle = "1px solid #ccc";
                  var borderCSS = {
                    "border-left": borderStyle,
                    "border-right": borderStyle
                  };
                  if (isFirstMember) borderCSS["border-top"] = borderStyle;
                  if (isLastMember) borderCSS["border-bottom"] = borderStyle;
                  $cell.css(borderCSS);
                });
              }
            }
          }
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
                orderedRows[orderRowIndex].row.attr("id", "iisdFacultyEditOrderRow" + orderRowIndex);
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
            console.info("IISD Faculty Edit: ordered matching faculty fields:", orderedFieldNames.join(", "));
          } else {
            console.warn("IISD Faculty Edit: no configured faculty fields matched this page.");
          }
        }

        for (var relatedIndex = 0; relatedIndex < mappings.length; relatedIndex += 1) {
          var relatedMapping = mappings[relatedIndex];
          if (relatedMapping && relatedMapping.source === "table") {
            // Related tables remain metadata-only until a district-specific binding is implemented.
            console.info("IISD Faculty Edit: mapping requires a district-specific data binding and is not rendered:", relatedMapping.field);
          }
        }

        // Apply indent/box styling to Michigan-added rows that follow a headerrow pattern
        var $statusRow = $j("#editPageTRStatus");
        if ($statusRow.length) {
          var $allRows = $facultyTableBody.find("tr");
          var statusRowIndex = $allRows.index($statusRow);
          if (statusRowIndex !== -1) {
            var rowsAfterStatus = $allRows.slice(statusRowIndex + 1);
            var currentHeaderRow = null;
            var memberRowsUnderHeader = [];

            rowsAfterStatus.each(function () {
              var $row = $j(this);
              var isHeader = /(?:^|\s)headerrow(?:\s|$)/i.test($row.attr("class") || "");

              if (isHeader) {
                // Apply styling to the previous group of member rows
                if (memberRowsUnderHeader.length) {
                  memberRowsUnderHeader.forEach(function ($memberRow, memberIndex) {
                    var isFirstMember = memberIndex === 0;
                    var isLastMember = memberIndex === memberRowsUnderHeader.length - 1;

                    // Add indent styling to the first column
                    $memberRow.find("td, th").first().css("padding-left", "2em");

                    // Add borders to create a box effect
                    $memberRow.find("td, th").each(function () {
                      var $cell = $j(this);
                      var borderStyle = "1px solid #ccc";
                      var borderCSS = {
                        "border-left": borderStyle,
                        "border-right": borderStyle
                      };
                      if (isFirstMember) borderCSS["border-top"] = borderStyle;
                      if (isLastMember) borderCSS["border-bottom"] = borderStyle;
                      $cell.css(borderCSS);
                    });
                  });
                }
                currentHeaderRow = $row;
                memberRowsUnderHeader = [];
              } else {
                // This is a member row under the current header
                memberRowsUnderHeader.push($row);
              }
            });

            // Don't forget to style the last group of rows
            if (memberRowsUnderHeader.length) {
              memberRowsUnderHeader.forEach(function ($memberRow, memberIndex) {
                var isFirstMember = memberIndex === 0;
                var isLastMember = memberIndex === memberRowsUnderHeader.length - 1;

                // Add indent styling to the first column
                $memberRow.find("td, th").first().css("padding-left", "2em");

                // Add borders to create a box effect
                $memberRow.find("td, th").each(function () {
                  var $cell = $j(this);
                  var borderStyle = "1px solid #ccc";
                  var borderCSS = {
                    "border-left": borderStyle,
                    "border-right": borderStyle
                  };
                  if (isFirstMember) borderCSS["border-top"] = borderStyle;
                  if (isLastMember) borderCSS["border-bottom"] = borderStyle;
                  $cell.css(borderCSS);
                });
              });
            }
          }
        }
      }

      // Load deployment defaults before resolving order keys so newly merged groups are visible.
      // Always apply the page changes: if the defaults request fails, saved configuration still works.
      $j.getJSON("/admin/iisd_configuration/default-column-groups-staff-demographics.json?v=26.12.80")
        .done(applyDeployedColumnGroups)
        .fail(function () {
          console.warn("IISD Faculty Edit: default column-group configuration could not be loaded.");
        })
        .always(function () {
          applyFacultyPageChanges();
          next();
        });
    });
  });
});
