const assignmentSchema = {
  CreateAssignment: {
    type: "object",
    required: ["teacherId", "subjectId", "classIds"],
    properties: {
      teacherId: { type: "string", format: "uuid" },
      subjectId: { type: "string", format: "uuid" },
      classIds: {
        type: "array",
        minItems: 1,
        items: { type: "string", format: "uuid" },
        description: "Classes in which this teacher teaches the subject",
      },
    },
  },

  CreateTeacherWithAccount: {
    type: "object",
    required: ["firstName", "lastName", "email", "staffId"],
    properties: {
      firstName: { type: "string", example: "Mary" },
      lastName: { type: "string", example: "Ngu" },
      email: { type: "string", format: "email", example: "mary.ngu@example.com" },
      staffId: { type: "string", example: "T-001" },
      department: { type: "string", example: "Sciences" },
      phone: { type: "string", example: "+237670000000" },
      qualification: { type: "string", example: "B.Sc. Mathematics" },
      password: { type: "string", minLength: 8, description: "Optional. A password is generated when omitted." },
      assignments: {
        type: "array",
        description: "Optional starting subjects and classes",
        items: {
          type: "object",
          required: ["subjectId", "classIds"],
          properties: {
            subjectId: { type: "string", format: "uuid" },
            classIds: { type: "array", items: { type: "string", format: "uuid" } },
          },
        },
      },
    },
  },
};

export default assignmentSchema;
