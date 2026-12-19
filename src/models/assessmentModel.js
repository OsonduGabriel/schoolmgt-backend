import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// One test, sequence or exam of a grading scheme (for example SEQ1 out of 20).
// `term` null means it is used in every term; otherwise only in that term
// (Cameroon style: SEQ1 and SEQ2 in the first term, SEQ3 and SEQ4 in the second).
const Assessment = sequelize.define(
  "Assessment",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "schools", key: "id" },
    },

    schemeId: { type: DataTypes.UUID, allowNull: false },

    key: { type: DataTypes.STRING(20), allowNull: false },
    label: { type: DataTypes.STRING(60), allowNull: false },
    maxScore: { type: DataTypes.FLOAT, allowNull: false },
    term: { type: DataTypes.ENUM("First Term", "Second Term", "Third Term"), allowNull: true },
    order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  },
  {
    tableName: "assessments",
    timestamps: true,
    indexes: [{ unique: true, name: "assessments_scheme_key_unique", fields: ["schemeId", "key"] }],
  }
);

export default Assessment;
