import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// One row = "this teacher teaches this subject in this class".
// A teacher can have many rows (several subjects, several classes).
// A subject in a class can have several teachers (co-teaching).
const TeachingAssignment = sequelize.define(
  "TeachingAssignment",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    // Owning school (tenant). Set automatically by the tenant guard.
    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "schools",
        key: "id",
      },
    },

    teacherId: {
      type: DataTypes.UUID,
      allowNull: false,
    },

    subjectId: {
      type: DataTypes.UUID,
      allowNull: false,
    },

    classId: {
      type: DataTypes.UUID,
      allowNull: false,
    },
  },
  {
    tableName: "teaching_assignments",
    timestamps: true,
    indexes: [
      // The same teacher cannot be given the same subject in the same class twice.
      // Several teachers MAY share a subject in a class (co-teaching).
      {
        unique: true,
        name: "teaching_assignments_unique_teacher_subject_class",
        fields: ["schoolId", "teacherId", "subjectId", "classId"],
      },
      { name: "teaching_assignments_teacher_idx", fields: ["teacherId"] },
      { name: "teaching_assignments_class_subject_idx", fields: ["classId", "subjectId"] },
    ],
  }
);

export default TeachingAssignment;
