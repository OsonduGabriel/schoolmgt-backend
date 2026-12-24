import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// Where a student was in one school year, written when the year is closed (promotion). Results,
// report cards and remarks for that year read it, so they do not move with the student.
const ClassHistory = sequelize.define(
  "ClassHistory",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    schoolId: { type: DataTypes.UUID, allowNull: true, references: { model: "schools", key: "id" } },
    studentId: { type: DataTypes.UUID, allowNull: false },
    session: { type: DataTypes.STRING, allowNull: false },
    classId: { type: DataTypes.UUID, allowNull: false },        // the class during that year
    movedToClassId: { type: DataTypes.UUID, allowNull: false }, // the same class for a repeater
    repeater: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }, // during that year
    classMasterName: { type: DataTypes.STRING, allowNull: true },
  },
  {
    tableName: "class_history",
    timestamps: true,
    indexes: [{ unique: true, name: "class_history_student_session_unique", fields: ["studentId", "session"] }],
  }
);

export default ClassHistory;
