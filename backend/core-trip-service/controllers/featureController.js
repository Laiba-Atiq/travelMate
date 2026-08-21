const featureService = require("../services/featureService");
const { success, error } = require("../utils/apiResonse");

// GET /features — the landing page's feature cards, in display order.
const getFeatures = async (req, res) => {
  try {
    const features = await featureService.listFeatures();
    return success(res, 200, "Features fetched.", features);
  } catch (err) {
    return error(res, err.statusCode || 500, err.message || "Could not fetch features.");
  }
};

module.exports = { getFeatures };
