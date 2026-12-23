import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// One score of one student, in one subject, for one assessment, in one term and session.
// A missing score is simply a missing row (never 0), so an absent student is not graded as zero.
const Mark = sequelize.define(
  "Mark",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "schools", key: "id" },
    },

    studentId: { type: DataTypes.UUID, allowNull: false },
    subjectId: { type: DataTypes.UUID, allowNull: false },
    assessmentId: { type: DataTypes.UUID, allowNull: false },

    term: { type: DataTypes.ENUM("First Term", "Second Term", "Third Term"), allowNull: false },
    session: { type: DataTypes.STRING, allowNull: false },

    // The class the student was in when the mark was entered, so that old terms keep their own
    // subjects, coefficients and classmates after a change of class. Null on older rows.
    classId: { type: DataTypes.UUID, allowNull: true },

    score: { type: DataTypes.FLOAT, allowNull: false, validate: { min: 0 } },
  },
  {
    tableName: "marks",
    timestamps: true,
    indexes: [
      {
        unique: true,
        name: "marks_student_subject_assessment_term_session_unique",
        fields: ["studentId", "subjectId", "assessmentId", "term", "session"],
      },
      { name: "marks_subject_term_session_idx", fields: ["subjectId", "term", "session"] },
    ],
  }
);

export default Mark;
