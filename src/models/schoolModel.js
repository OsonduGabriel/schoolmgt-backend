import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";

// A school is a tenant: everything else in the system belongs to exactly one school.
const School = sequelize.define(
  "School",
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },

    name: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    // Short unique identifier, stored upper-case (e.g. "GHS-BUEA")
    code: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
    },

    email: {
      type: DataTypes.STRING,
      allowNull: true,
      validate: { isEmail: true },
    },

    phone: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    address: {
      type: DataTypes.STRING,
      allowNull: true,
    },

    // Printed under the header of the report card
    // the ready-made report card template the school chose (null = the default)
    cardDesign: {
      type: DataTypes.STRING(30),
      allowNull: true,
    },
    motto: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },

    // A suspended school cannot log in or use the API; nothing is deleted.
    status: {
      type: DataTypes.ENUM("active", "suspended"),
      allowNull: false,
      defaultValue: "active",
    },
  },
  {
    tableName: "schools",
    timestamps: true,
  }
);

export default School;
