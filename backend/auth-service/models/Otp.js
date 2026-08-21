const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Otp = sequelize.define(
  "Otp",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    email: {
      type: DataTypes.STRING(190),
      allowNull: false,
      // Not a foreign key to users.email on purpose — a signup OTP is  created before a users row exists for this address.
    },

    otp_code: {
      type: DataTypes.STRING(255),
      allowNull: false, // stores a hash, never the plain code
    },

    purpose: {
      type: DataTypes.ENUM("signup", "login", "password_reset"),
      allowNull: false,
      defaultValue: "signup",
    },

    is_used: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    is_expired: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },

    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },

    attempt_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },

    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "otps",
    timestamps: false,
  }
);

module.exports = Otp;
