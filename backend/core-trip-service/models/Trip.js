const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const Trip = sequelize.define(
  "Trip",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },

    user_id: {
      type: DataTypes.INTEGER,
      allowNull: false, // refers to Auth Service's users.id
    },

    trip_type: {
      type: DataTypes.ENUM("solo", "group"),
      allowNull: false,
      defaultValue: "solo",
    },


    traveler_count: {
      // TOTAL people the itinerary is for, creator included. This is what
      // the AI sizes accommodation and transport against.
      type: DataTypes.INTEGER,
      allowNull: true,
    },

    age_groups: {
      type: DataTypes.JSON, // e.g. ["adults","children"] — see tripService.AGE_GROUPS
      allowNull: true,
    },


    title: {
      type: DataTypes.STRING(150),
      allowNull: true,
    },

    destinations: {
      type: DataTypes.JSON, // array of place names, e.g. ["Eiffel Tower", "Louvre"].
      // Free text, not FK-linked to the destinations catalog table — a user
      // can type places that aren't in the catalog at all.
      allowNull: true, // null is valid when destination_mode = 'ai_selected'
      // and generation hasn't run yet.
    },

    country: {
      type: DataTypes.STRING(80), // optional — used to scope AI-selection,
      // or just kept for reference/filtering even when destinations were picked manually.
      allowNull: true,
    },

    origin_city: {
      // Where the traveller is actually leaving FROM — not part of the
      // original Plan a Trip wizard spec, added because the AI planner had
      // no way to know this and was guessing at a starting point (usually
      // Islamabad, for any Pakistan trip) when estimating transport cost
      // and travel time. Free text like `country`, not FK-linked to the
      // destinations catalog — a traveller's home city is very often not
      // a catalog destination at all. Optional: omitting it just means the
      // AI keeps guessing a plausible starting point, same as before this
      // column existed.
      type: DataTypes.STRING(120),
      allowNull: true,
    },

    destination_mode: {
      type: DataTypes.ENUM("manual", "ai_selected"),
      allowNull: false,
      defaultValue: "manual",
    },

    start_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },

    end_date: {
      type: DataTypes.DATEONLY,
      allowNull: true,
    },

    budget_min: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },

    budget_max: {
      type: DataTypes.DECIMAL(12, 2),
      allowNull: true,
    },

    currency: {
      type: DataTypes.STRING(3), // ISO 4217, e.g. "PKR", "USD"
      allowNull: false,
      defaultValue: "PKR",
    },


    interests: {
      // Selectable chips, not free text, so the AI gets a consistent
      // vocabulary — see tripService.INTERESTS.
      type: DataTypes.JSON,
      allowNull: true,
    },

    accommodation_preference: {
      type: DataTypes.JSON, // e.g. ["hotel","guesthouse"] — see tripService.ACCOMMODATION
      allowNull: true,
    },

    special_requirements: {
      // { dietary, accessibility, mobility, avoid, other, notes } — all
      // optional strings. Replaces the old single restrictions VARCHAR(255),
      // which had to hold dietary needs and wheelchair access in one field.
      type: DataTypes.JSON,
      allowNull: true,
    },

    status: {
      type: DataTypes.ENUM("draft", "planned", "ongoing", "completed"),
      allowNull: false,
      defaultValue: "draft",
    },

    itinerary_json: {
      type: DataTypes.JSON,
      allowNull: true,
    },


    created_at: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    tableName: "trips",
    timestamps: false,
  }
);

module.exports = Trip;
