import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import swaggerUi from "swagger-ui-express";
import swaggerSpec from "./src/swagger/swagger.js";
import { errorHandler } from "./src/middleware/errorHandler.js";
import sequelize from "./src/config/database.js";
import "./src/models/index.js";
import Routes from "./src/routes/index.js"

dotenv.config();

const app = express();
app.disable("x-powered-by");

// How many proxies sit in front of the server, so that req.ip is the visitor's address.
// Unset = none trusted.
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY));

// CORS: allow the frontend origins listed in CORS_ORIGINS (comma separated).
// Example: CORS_ORIGINS=http://localhost:5173,https://your-frontend.vercel.app
const allowedOrigins = (process.env.CORS_ORIGINS || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// 2 MB: an edited report card layout is saved as JSON (the default 100 KB is too small for it)
app.use(express.json({ limit: "2mb" }));

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "School Record Management API",
    version: "1.0.0",
    status: "Running"
  });
});

//swagger doc
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));

//api routes
app.use("/api/v1", Routes)

//404 middleware
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found."
  });
});

//error handler
app.use(errorHandler)

const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    // Test the database connection
    await sequelize.authenticate();
    console.log("Database connected successfully.");

    // Create tables (development only)
    await sequelize.sync({ alter: true });

    // sync never removes an index that left the model. This one used to forbid two
    // teachers teaching the same subject in the same class; drop it if it still exists.
    await sequelize.query('DROP INDEX IF EXISTS "teaching_assignments_school_class_subject_unique"');
    console.log("Models synchronized.");

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to connect to the database.");
    console.error(error.message);
  }
}

startServer();