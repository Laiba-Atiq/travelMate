const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB } = require("./config/db");
require("./models/User");  //at startup we load every model once so Sequelize knows every model
require("./models/Otp");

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

const authRoutes = require("./routes/authRoutes");
app.use("/", authRoutes);
app.get("/health", (req, res) => res.json({ status: "ok" }));  // //to check if Auth Service is alive
 
const PORT = process.env.PORT || 5001;

connectDB()  //dont start the server if the database is not connected
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Auth Service running on port ${PORT}`);
        });
    })
    .catch((err) => {
        console.error("Failed to start server:", err);
    });
