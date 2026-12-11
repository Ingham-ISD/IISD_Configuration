window.IISDEmergencyDefinition = (function () {
  var fields = [
    ["EmergContact1", "Emergency Contact 1", "#emergencyPageTREmergContact1"],
    ["EmergContact2", "Emergency Contact 2", "#emergencyPageTREmergContact2"],
    ["EmergContact3", "Emergency Contact 3", "#emergencyPageTREmergContact3"],
    ["Doctor", "Doctor", "#emergencyPageTRDoctor"],
    ["Dentist", "Dentist", "#emergencyPageTRDentist"],
    ["MedicalConsiderations", "Medical Considerations", "#emergencyPageTRMedicalConsiderations"],
    ["Allergies", "Allergies", "#emergencyPageTRAllergies"],
    ["Immunizations", "Immunizations", "#emergencyPageTRImmunizations"],
    ["MedicalAlertText", "Medical Alert Text", "#emergencyPageTRMedicalAlertText"],
    ["MedicalAlertExpires", "Medical Alert Expires", "#emergencyPageTRMedicalAlertExpires"]
  ];
  var concussion = {
    label: "Concussion Awareness", field: "Concussion_Awareness", source: "student",
    table: "", coreTable: "Students", alternateCoreTable: ""
  };
  return {
    fields: fields,
    studentFields: [concussion],
    extensionFields: [],
    makeDefaultConfig: function () {
      return {
        version: 1,
        order: fields.map(function (field) { return field[0]; }),
        columnGroups: [],
        disabledDefaultGroups: [],
        readOnlyFields: [],
        hiddenFields: [],
        additionalFields: [],
        autocompleteSettings: {}
      };
    }
  };
}());
