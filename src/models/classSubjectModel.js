import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// A subject as taught in one class: its coefficient, the group it is listed under on the report
// card (ARTS, SCIENCE, OTHER ...) and its position in the list.
const ClassSubject = sequelize.define(
  "ClassSubject",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "schools", key: "id" },
    },

    classId: { type: DataTypes.UUID, allowNull: false },
    subjectId: { type: DataTypes.UUID, allowNull: false },

    coefficient: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 1, validate: { min: 0.01 } },
    groupName: { type: DataTypes.STRING(60), allowNull: true },
    order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  },
  {
    tableName: "class_subjects",
    timestamps: true,
    indexes: [{ unique: true, name: "class_subjects_class_subject_unique", fields: ["classId", "subjectId"] }],
  }
);

export default ClassSubject;
