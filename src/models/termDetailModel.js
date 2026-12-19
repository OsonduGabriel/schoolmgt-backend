import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// Details the school prints on EVERY report card of one term and session:
// the town the cards are issued in ("Done in Mutengene"), the date they are issued
// and the date the school resumes. Entered once by the admin.
const TermDetail = sequelize.define(
  "TermDetail",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },

    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: "schools", key: "id" },
    },

    term: { type: DataTypes.ENUM("First Term", "Second Term", "Third Term"), allowNull: false },
    session: { type: DataTypes.STRING, allowNull: false },

    issuedAt: { type: DataTypes.STRING(100), allowNull: true },
    issuedOn: { type: DataTypes.DATEONLY, allowNull: true },
    resumesOn: { type: DataTypes.DATEONLY, allowNull: true },
  },
  {
    tableName: "term_details",
    timestamps: true,
    indexes: [{ unique: true, name: "term_details_school_term_session_unique", fields: ["schoolId", "term", "session"] }],
  }
);

export default TermDetail;
