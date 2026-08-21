const Feature = require("../models/Feature");

// Public, read-only landing page content — no auth, same shape as
// destinationService's public reads.
async function listFeatures() {
  return Feature.findAll({ order: [["sort_order", "ASC"], ["id", "ASC"]] });
}

module.exports = { listFeatures };
