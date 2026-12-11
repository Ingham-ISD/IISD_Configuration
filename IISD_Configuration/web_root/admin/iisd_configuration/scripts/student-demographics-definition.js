window.IISDStudentDemographicsDefinition = (function () {
  // Standard page fields that can be reordered without creating new database mappings.
  var defaults = [
    ["Name", "Last, First name"],
    ["LegalName", "Legal Name"],
    ["HomeAddress", "Home Address"],
    ["MailingAddress", "Mailing Address - Copy From Home Address"],
    ["PhoneNumbers", "Phone Numbers"],
    ["Age", "Age"],
    ["AggMembership", "Aggregate days of membership (YTD)"],
    ["Neighborhood", "Area/Neighborhood"],
    ["dob", "DOB"],
    ["Ethnicity", "Federal Ethnicity and Race"],
    ["gender", "Gender"],
    ["GradeLevel", "Grade Level"],
    ["GradYear", "Graduation Year"],
    ["PreviousStudentId", "Previous Student ID"],
    ["ssn", "Social Security number"],
    ["StudentNumber", "Student Number"],
    ["OldGuardianship", "Legacy Guardianship"]
  ];

  var studentFields = [];
  var extensionFields = [];

  // These mappings are included in fresh and reset configurations when registered.
  var defaultExtensionMappings = [
    {
      label: "School Email",
      field: "School_Email",
      source: "extension",
      table: "U_IISD_Students",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-school-email"
    },
    {
      label: "Personal Email",
      field: "Personal_Email",
      source: "extension",
      table: "U_IISD_Students",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-personal-email"
    },
    {
      label: "American Indian or Alaska Native",
      field: "ethnicIndian",
      source: "extension",
      table: "S_MI_STU_GC_X",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-ethnic-indian"
    },
    {
      label: "Asian",
      field: "ethnicAsian",
      source: "extension",
      table: "S_MI_STU_GC_X",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-ethnic-asian"
    },
    {
      label: "Black or African-American",
      field: "ethnicBlack",
      source: "extension",
      table: "S_MI_STU_GC_X",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-ethnic-black"
    },
    {
      label: "Native Hawaiian or Other Pacific Islander",
      field: "ethnicPacific",
      source: "extension",
      table: "S_MI_STU_GC_X",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-ethnic-pacific"
    },
    {
      label: "White",
      field: "ethnicWhite",
      source: "extension",
      table: "S_MI_STU_GC_X",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-ethnic-white"
    },
    {
      label: "Hispanic or Latino",
      field: "ethnicHispanic",
      source: "extension",
      table: "S_MI_STU_GC_X",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-ethnic-hispanic"
    }
  ];

  var defaultStudentMappings = [
    {
      label: "Home Room",
      field: "home_room",
      source: "student",
      table: "",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "",
      writeBack: "",
      orderId: "mapping-iisd-home-room"
    }
  ];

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
  function getMappingOrderKey(mapping) {
    return "mapping:" + mapping.orderId;
  }
  function makeDefaultConfig() {
    var mappings = defaultExtensionMappings.filter(function (mapping) {
      return extensionFields.some(function (field) {
        return field.table.toLowerCase() === mapping.table.toLowerCase() &&
          field.field.toLowerCase() === mapping.field.toLowerCase();
      });
    }).map(function (mapping) {
      var copy = {};
      Object.keys(mapping).forEach(function (key) { copy[key] = mapping[key]; });
      return copy;
    });
    var studentMappings = defaultStudentMappings.filter(function (mapping) {
      return studentFields.some(function (field) {
        return field.field.toLowerCase() === mapping.field.toLowerCase();
      });
    }).map(function (mapping) {
      var copy = {};
      Object.keys(mapping).forEach(function (key) { copy[key] = mapping[key]; });
      return copy;
    });
    var order = defaults.filter(function (item) {
      return item[0] !== "Neighborhood";
    }).map(function (item) { return item[0]; });
    order.splice(order.indexOf("dob") + 1, 0, "submit:submit-1796999638910-1");
    var legacyGuardianshipIndex = order.indexOf("OldGuardianship");
    if (studentMappings.length) order.splice(legacyGuardianshipIndex, 0, getMappingOrderKey(studentMappings[0]));
    return {
      version: 1,
      order: order.concat(mappings.map(getMappingOrderKey)),
      columnGroups: [],
      disabledDefaultGroups: [],
      readOnlyFields: [],
      hiddenFields: mappings.map(getMappingOrderKey),
      additionalFields: mappings.concat(studentMappings),
      autocompleteSettings: {}
    };
  }
  return { fields: defaults, studentFields: studentFields, extensionFields: extensionFields,
    defaultExtensionMappings: defaultExtensionMappings,
    rowIds: rowIds, validationKeys: validationKeys, makeDefaultConfig: makeDefaultConfig };
})();
