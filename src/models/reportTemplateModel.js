import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// A report card design copied from an uploaded Excel file. `layout` is the JSON the frontend draws;
// `original` is the uploaded file, kept only so another sheet can be imported later.
const ReportTemplate = sequelize.define(
  "ReportTemplate",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    schoolId: { type: DataTypes.UUID, allowNull: true, references: { model: "schools", key: "id" } },
    name: { type: DataTypes.STRING(150), allowNull: false },
    fileName: { type: DataTypes.STRING(255), allowNull: true },
    sheetName: { type: DataTypes.STRING(150), allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    layout: { type: DataTypes.JSONB, allowNull: false },
    warnings: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    notes: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    report: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
    original: { type: DataTypes.BLOB("long"), allowNull: true },
  },
  { tableName: "report_templates", timestamps: true }
);

export default ReportTemplate;
