window.IISDStaffPageDefinition = (function () {
  // Standard page fields that can be reordered without creating new database mappings.
  var defaults = [
    ["Last_Name", "Last name"],
    ["preferredname", "Preferred name"],
    ["email_addr", "Email address"],
    ["title", "Title"],
    ["gender", "Gender"],
    ["Ethnicity", "Ethnicity and Race (Hispanic/Latino, Race, Reporting Ethnicity)"],
    ["teachernumber", "Teacher number"],
    ["sif_stateprid", "StatePrId"],
    ["homeroom", "Homeroom"],
    ["homeschool", "Home School"],
    ["lunch_id", "Lunch ID"],
    ["home_phone", "Home phone"],
    ["school_phone", "School phone"],
    ["street", "Street"],
    ["city", "City / state / ZIP"],
    ["ssn", "Social Security number"],
    ["dob", "Date of birth"],
    ["StaffStatus", "Staff type"],
    ["status", "Status"]
  ];

  // Catalog entries mirror the fields declared in user_schema_root; they do not create fields.
  var extensionFields = [
    {
      label: "Supervised By",
      field: "Supervised_By",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_SchoolStaff",
      coreTable: "SchoolStaff",
      alternateCoreTable: "Teachers"
    },
    {
      label: "Program",
      field: "Program",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_Users",
      coreTable: "Users",
      alternateCoreTable: "Teachers"
    },
    {
      label: "Department",
      field: "Department",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_Users",
      coreTable: "Users",
      alternateCoreTable: "Teachers"
    },
    {
      label: "SMARTID",
      field: "SMARTID",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_Users",
      coreTable: "Users",
      alternateCoreTable: "Teachers"
    },
    {
      label: "Work Location Secondary",
      field: "Work_Location_Secondary",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_Users",
      coreTable: "Users",
      alternateCoreTable: "Teachers"
    },
    {
      label: "Work Location Primary",
      field: "Work_Location_Primary",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_Users",
      coreTable: "Users",
      alternateCoreTable: "Teachers"
    },
    {
      label: "Mobile Carrier",
      field: "mobile_carrier",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_Users",
      coreTable: "Users",
      alternateCoreTable: "Teachers"
    },
    {
      label: "Mobile Phone",
      field: "mobile_phone",
      table: "U_IISD_Teachers",
      dbTableName: "U_IISD_Users",
      coreTable: "Users",
      alternateCoreTable: "Teachers"
    }
  ];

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
    sif_stateprid: "editPageTRSIF_StatePrId",
    homeroom: "editPageTRHomeroom",
    lunch_id: "editPageTRLunchId",
    home_phone: "editPageTRHome_Phone",
    school_phone: "editPageTRSchool_Phone",
    street: "editPageTRStreet",
    city: "editPageTRCity",
    ssn: "editPageTRSSN",
    dob: "editPageTRDOB",
    StaffStatus: "editPageTRStaffStatus",
    status: "editPageTRStatus"
  };

  var validationKeys = {
    Last_Name: "teachers.last_name",
    preferredname: "teachers.preferredname",
    email_addr: "teachers.email_addr",
    title: "teachers.title",
    gender: "teachers.gender",
    Ethnicity: "teachers.ethnicity",
    teachernumber: "teachers.teachernumber",
    sif_stateprid: "teachers.sif_stateprid",
    homeroom: "teachers.homeroom",
    homeschool: "teachers.homeschool",
    lunch_id: "teachers.lunch_id",
    home_phone: "teachers.home_phone",
    school_phone: "teachers.school_phone",
    street: "teachers.street",
    city: "teachers.city",
    ssn: "teachers.ssn",
    dob: "teachers.dob",
    StaffStatus: "teachers.staffstatus",
    status: "teachers.status"
  };

  function makeDefaultConfig() {
    return {
      version: 1,
      order: defaults.map(function (item) { return item[0]; })
        .concat(["submit:submit-1796998765859-1"]),
      columnGroups: [],
      disabledDefaultGroups: [],
      readOnlyFields: [],
      hiddenFields: [],
      additionalFields: [],
      autocompleteSettings: {}
    };
  }
  function findFormTable($j) {
    var $table = $j("#staffCreateForm .box-round table").first();
    if (!$table.length) $table = $j("#editPageTRTitle").closest("table");
    if (!$table.length) $table = $j(".box-round table").first();
    return $table;
  }
  function normalizeExtensionMapping(mapping) {
    if (!mapping || mapping.source !== "extension" || typeof mapping.table !== "string") return;
    var oldTableName = mapping.table.toLowerCase();
    if (oldTableName === "u_iisd_users" || oldTableName === "u_iisd_schoolstaff" ||
      oldTableName === "u_iisd_teachers") {
      mapping.table = "U_IISD_Teachers";
    }
  }
  return { fields: defaults, extensionFields: extensionFields, rowIds: rowIds,
    validationKeys: validationKeys, makeDefaultConfig: makeDefaultConfig,
    defaultColumnGroupsFile: "staff-demographics-default-column-groups.json",
    findFormTable: findFormTable, normalizeExtensionMapping: normalizeExtensionMapping };
})();
