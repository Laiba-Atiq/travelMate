const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB } = require("./config/db");
require("./models/Trip");
require("./models/Destination");
require("./models/DestinationReview");
require("./models/Feature");
require("./models/Faq");

const tripRoutes = require("./routes/tripRoutes");
const destinationRoutes = require("./routes/destinationRoutes");
const featureRoutes = require("./routes/featureRoutes");
const faqRoutes = require("./routes/faqRoutes");

// Browser-facing, so CORS is configured rather than left open.
// `cors()` with no arguments reflects any origin, which means any website a
// signed-in user visits can call this API from their browser. The allowed
// origins are read from the environment so a deployment can set its own
// without a code change; several may be listed, comma-separated.
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const corsOptions = {
  origin(origin, callback) {
    // A request with no Origin header is not a browser cross-origin request
    // — curl, a health check, or a server-to-server call — so it is allowed
    // through. CORS is a browser policy; it was never the access control.
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    // Disallowed: answer without the header rather than throwing. Passing an
    // Error here surfaces as a 500, which misreports a policy decision as a
    // server fault and clutters the logs. Omitting the header is what the
    // browser actually acts on — it discards the response either way, and
    // the real protection is the token check further down the stack.
    return callback(null, false);
  },
  credentials: true,
};

const app = express();

app.use(cors(corsOptions));
app.use(express.json());

app.use("/", tripRoutes);
app.use("/", destinationRoutes);
app.use("/", featureRoutes);
app.use("/", faqRoutes);

app.get("/health", (req, res) => res.json({ status: "ok" }));

const PORT = process.env.PORT || 5004;

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Core Trip Service is running on http://localhost:${PORT}`);
  });
});
