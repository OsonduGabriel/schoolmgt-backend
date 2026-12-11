import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// One row = "this teacher teaches this subject in this class".
// A teacher can have many rows (several subjects, several classes).
// A subject in a class has at most ONE teacher.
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
      {
        unique: true,
        name: "teaching_assignments_school_class_subject_unique",
        fields: ["schoolId", "classId", "subjectId"],
      },
      { name: "teaching_assignments_teacher_idx", fields: ["teacherId"] },
    ],
  }
);

export default TeachingAssignment;
