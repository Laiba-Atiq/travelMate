const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const DestinationReview = sequelize.define(
  "DestinationReview",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    destination_id: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false, // refers to Auth Service's users.id
    },
    rating: {
      type: DataTypes.TINYINT,
      allowNull: false,
    },
    review: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    photos: {
      type: DataTypes.JSON, // e.g. ["url1", "url2"]
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "destination_reviews",
    timestamps: false,
  }
);

module.exports = DestinationReview;
