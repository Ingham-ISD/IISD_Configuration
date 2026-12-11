window.IISDTransferDefinition = {
  fields: [
    ["EntryDate", "Entry Date", "#fieldEntryDate"],
    ["EntryCode", "Entry Code", "#selectEntryCode"],
    ["EntryComment", "Entry Comment", "#fieldTransferComment"],
    ["ExitDate", "Exit Date", "#fieldExitDate"],
    ["ExitCode", "Exit Code", "#selectExitCode"],
    ["ExitComment", "Exit Comment", "#fieldExitComment"],
    ["FTE", "FTE", "#selectFTEId"],
    ["GradeLevel", "Grade Level", "#selectGradeLevel"],
    ["Track", "Track", "#selectTrack"],
    ["DistrictOfResidence", "District of Residence", "#selectDistOfResidence"],
    ["ApprovalStatus", "Approval Status", "#approvalStatus", true],
    ["ApprovedBy", "Approved By", "#approvedBy", true],
    ["ApprovalDate", "Approval Date", "#approvalDate", true],
    ["ApprovalTime", "Approval Time", "#approvalStartTime", true]
  ],
  extensionFields: [{
    label: "Graduation Date",
    field: "Graduation_Date",
    table: "U_IISD_Students",
    dbTableName: "U_IISD_Students",
    coreTable: "Students",
    alternateCoreTable: ""
  }],
  makeDefaultConfig: function () {
    var mapping = {
      label: "Graduation Date",
      field: "Graduation_Date",
      source: "extension",
      table: "U_IISD_Students",
      coreTable: "Students",
      alternateCoreTable: "",
      joinKey: "DCID",
      writeBack: "",
      orderId: "mapping-iisd-graduation-date"
    };
    var members = ["ApprovalStatus", "ApprovedBy", "ApprovalDate", "ApprovalTime"];
    return {
      version: 1,
      order: ["EntryDate", "EntryCode", "EntryComment", "ExitDate", "ExitCode", "ExitComment",
        "mapping:" + mapping.orderId, "FTE", "GradeLevel", "Track", "DistrictOfResidence", "group:group-transfer-district"],
      columnGroups: [{
        groupId: "group-transfer-district",
        label: "Gaining or Loosing District",
        headerMode: "existing",
        headerRowId: "",
        members: members,
        memberRowIds: {},
        memberOrder: members.map(function (fieldKey) { return { fieldKey: fieldKey }; })
      }],
      disabledDefaultGroups: [],
      readOnlyFields: [],
      hiddenFields: [],
      additionalFields: [mapping],
      autocompleteSettings: {}
    };
  }
};
