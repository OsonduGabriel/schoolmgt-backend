import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// How one school grades. One scheme per school (unique schoolId).
//
//  combineMethod "average": a subject's figure is the average of its assessments, each scaled to
//                           overallMax (Frankvic: SEQ1 and SEQ2 /20 -> average /20).
//  combineMethod "sum":     a subject's figure is the sum of its assessments; the subject maximum is
//                           the sum of their maxima (CA /40 + Exam /60 -> /100). overallMax is ignored.
//
// The subject total is that figure multiplied by the subject's coefficient (1 when none is set).
// Bands are lists of { minPercent, label }: the first band, highest first, whose minPercent the
// percentage reaches gives the label. One band must start at 0.
const GradingScheme = sequelize.define(
  "GradingScheme",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "schools", key: "id" },
    },

    name: { type: DataTypes.STRING, allowNull: false },
    combineMethod: { type: DataTypes.ENUM("average", "sum"), allowNull: false, defaultValue: "average" },
    overallMax: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 20 },

    // A student passes a subject when the subject figure (before the coefficient) reaches this,
    // and passes the term when the overall average reaches passMark. Both are in the same units
    // as the subject figure (out of overallMax, or out of the summed maxima).
    passMark: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 10 },
    subjectPassMark: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 10 },

    // Average at or above this goes on the honour roll (null: no honour roll)
    honourRollMin: { type: DataTypes.FLOAT, allowNull: true },

    subjectBands: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },

    // Optional different subject bands for some coefficients, checked in order; the first rule
    // that matches the subject's coefficient wins, otherwise subjectBands applies.
    // [{ minCoefficient?, maxCoefficient?, bands: [{ minPercent, label }] }]
    // (Frankvic's card: CVWA needs 80% in a coefficient 5 subject but 90% in coefficient 3 and 2.)
    subjectBandRules: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
    overallBands: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] },
  },
  {
    tableName: "grading_schemes",
    timestamps: true,
    indexes: [{ unique: true, name: "grading_schemes_school_unique", fields: ["schoolId"] }],
  }
);

export default GradingScheme;
