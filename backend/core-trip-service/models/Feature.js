const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

// Landing page "From daydream to departure" feature cards. Previously a
// hardcoded array in the frontend; moved here so editing what the landing
// page says is a data change, not a code change.
const Feature = sequelize.define(
  "Feature",
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING(120),
      allowNull: false,
    },
    description: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    icon_name: {
      // A lucide-react icon name, e.g. "Sparkles". Resolved on the frontend
      // against a small explicit registry (lib/featureIcons.js) rather than
      // a dynamic lookup across the whole icon library, which would defeat
      // tree-shaking and drag the entire icon set into the client bundle.
      type: DataTypes.STRING(50),
      allowNull: true,
    },
    image_url: {
      // Alternative to icon_name for a future custom SVG/image instead of a
      // stock icon. The frontend prefers image_url when both are set.
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    sort_order: {
      // Display order as DATA, not row-id order — a future reorder should
      // not mean renumbering ids.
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
    tableName: "features",
    timestamps: false,
  }
);

module.exports = Feature;
