import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// The class teacher's and the principal's comment on one student's report card
// for one term and session. Either remark may be empty.
const ReportRemark = sequelize.define(
  "ReportRemark",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "schools", key: "id" },
    },

    term: { type: DataTypes.ENUM("First Term", "Second Term", "Third Term"), allowNull: false },
    session: { type: DataTypes.STRING, allowNull: false },

    teacherRemark: { type: DataTypes.TEXT, allowNull: true },
    principalRemark: { type: DataTypes.TEXT, allowNull: true },
  },
  {
    tableName: "report_remarks",
    timestamps: true,
    indexes: [{ unique: true, name: "report_remarks_student_term_session_unique", fields: ["studentId", "term", "session"] }],
  }
);

export default ReportRemark;
