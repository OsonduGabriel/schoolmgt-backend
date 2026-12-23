import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

const SchoolClass = sequelize.define(
  "SchoolClass",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    // Owning school (tenant). Nullable only until the one-time backfill has run
    // (scripts/backfillDefaultSchool.js); the stage E migration makes it NOT NULL.
    schoolId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: "schools",
        key: "id",
      },
    },

    // The class master (one teacher). Set only through PUT /classes/:id/class-master.
    classMasterId: {
      type: DataTypes.UUID,
      allowNull: true,
    },

    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    arm: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    capacity: {
      type: DataTypes.INTEGER,
      allowNull: true,
      validate: {
        min: 1,
      },
    },
  },
  {
    tableName: "classes",
    timestamps: true,
    indexes: [
      { unique: true, name: "classes_school_name_arm_unique", fields: ["schoolId", "name", "arm"] },
    ],
  }
);

export default SchoolClass;