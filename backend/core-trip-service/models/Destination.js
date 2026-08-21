const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Destination = sequelize.define(
  "Destination",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    country: {
      type: DataTypes.STRING(80),
      allowNull: false,
    },
    categories: {
      // Array, because a destination genuinely belongs to more than one:
      // Skardu is ["Mountain Valley", "Lake", "Desert"]. In Explore these
      // are FILTERS inside a country's page, not a level of the hierarchy —
      // the hierarchy is Countries -> Country -> Destinations.
      // Free text (no ENUM), so a new category needs no migration.
      type: DataTypes.JSON,
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    best_time_to_visit: {
      type: DataTypes.STRING(120), // e.g. "April to October"
      allowNull: true,
    },
    must_do_activities: {
      type: DataTypes.JSON, // e.g. ["Hike to Karimabad fort", "Visit Attabad Lake"]
      allowNull: true,
    },
    // No avg_budget column: a single figure per destination is meaningless
    // without knowing trip length, travel style and group size, all of
    // which live on the trip. The AI itinerary produces a real
    // budget_breakdown from those instead.
    cover_photo: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "destinations",
    timestamps: false,
  }
);

module.exports = Destination;
