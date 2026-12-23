import { DataTypes } from "sequelize";
import sequelize from "../config/database.js";
import "./tenantGuard.js";

const Student = sequelize.define(
  "Student",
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

    firstName: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    lastName: {
      type: DataTypes.STRING,
      allowNull: false,
    },

    gender: {
      type: DataTypes.ENUM("Male", "Female"),
      allowNull: false,
    },

    dateOfBirth: {
      type: DataTypes.DATEONLY,
      allowNull: false
    },

    admissionNumber: {
  type: DataTypes.STRING,
  allowNull: false,
},

  classId: {
  type: DataTypes.UUID,
  allowNull: false,
  references: {
    model: "classes",
    key: "id",
  },
},

  // Entered at registration; printed on the report card as Yes / No
  repeater: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },

  // Optional. A student only needs an email to get a login (and to receive result emails).
  // Unique per school when present; several students may have no email.
  email: {
  type: DataTypes.STRING,
  allowNull: true,
  validate: {
    isEmail: true,
  },
},

  // Login account of this student (set by an admin via PUT /students/:id/link-account).
  // Nullable: students created before this change have no account yet.
  userId: {
  type: DataTypes.UUID,
  allowNull: true,
  unique: true,
  references: {
    model: "users",
    key: "id",
  },
},
  },
  {
    tableName: "students",
    timestamps: true,
    indexes: [
      { unique: true, name: "students_school_admission_unique", fields: ["schoolId", "admissionNumber"] },
      { unique: true, name: "students_school_email_unique", fields: ["schoolId", "email"] },
    ],
  }
);

export default Student;