const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

// Landing page FAQ entries. Same reasoning as Feature: editing what the
// landing page says should be a data change, not a code change.
const Faq = sequelize.define(
  "Faq",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    question: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    answer: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    sort_order: {
      // Display order as DATA, not row-id order — reordering should not
      // mean renumbering ids.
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
    tableName: "faqs",
    timestamps: false,
  }
);

module.exports = Faq;
