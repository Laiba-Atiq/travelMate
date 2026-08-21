const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Email = sequelize.define(
  "Email",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    user_id: {
      type: DataTypes.INTEGER,
      allowNull: true, // nullable: an OTP email can be logged before a user fully exists
    },

    email_to: {
      type: DataTypes.STRING(190),
      allowNull: false,
    },

    subject: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },

    type: {
      type: DataTypes.ENUM("otp", "welcome", "password_reset"),
      allowNull: false,
    },

    status: {
      type: DataTypes.ENUM("sent", "failed"),
      allowNull: false,
      defaultValue: "sent",
    },

    sent_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "emails",
    timestamps: false,
  }
);

module.exports = Email;
