import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

// A picture a school owns: its logo, crest, signature, stamp, or a picture that came with an
// uploaded Excel card template (then templateId and ref are set). Stored in Postgres because the
// host's disk is not permanent.
const SchoolAsset = sequelize.define(
  "SchoolAsset",
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    schoolId: { type: DataTypes.UUID, allowNull: true, references: { model: "schools", key: "id" } },
    kind: { type: DataTypes.ENUM("logo", "crest", "signature", "stamp", "other"), allowNull: false, defaultValue: "other" },
    name: { type: DataTypes.STRING(150), allowNull: true },
    mime: { type: DataTypes.STRING(50), allowNull: false },
    size: { type: DataTypes.INTEGER, allowNull: false },
    data: { type: DataTypes.BLOB("long"), allowNull: false },
    templateId: { type: DataTypes.UUID, allowNull: true },
    ref: { type: DataTypes.STRING(30), allowNull: true },
  },
  { tableName: "school_assets", timestamps: true }
);

export default SchoolAsset;
