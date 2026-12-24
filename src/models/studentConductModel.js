import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// Discipline and attendance figures printed on one student's report card for one term
// and session. Entered by the class master or the admin. Every figure is optional:
// null prints blank, 0 prints 0.
const count = () => ({ type: DataTypes.FLOAT, allowNull: true, validate: { min: 0 } });

const StudentConduct = sequelize.define(
  "StudentConduct",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "schools", key: "id" },
    },

    term: { type: DataTypes.ENUM("First Term", "Second Term", "Third Term"), allowNull: false },
    session: { type: DataTypes.STRING, allowNull: false },

    punishment: { type: DataTypes.STRING(100), allowNull: true },
    absences: count(),
    lateness: count(),   // hours
    suspension: count(), // days
    dismissal: { type: DataTypes.STRING(100), allowNull: true },

    // Third term only: move the student up although the annual average is below the pass mark
    promotionGranted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  {
    tableName: "student_conduct",
    timestamps: true,
    indexes: [{ unique: true, name: "student_conduct_student_term_session_unique", fields: ["studentId", "term", "session"] }],
  }
);

export default StudentConduct;
