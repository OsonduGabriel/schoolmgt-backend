// Global error handling middleware
export const errorHandler = (error, req, res, next) => {

  console.error(error.errors || error);

  // Default to Internal Server Error
  let statusCode = error.statusCode || error.status || 500;
  let message = error.message || "Internal Server Error";
  if (error.type === "entity.too.large") message = "The file is too large.";

  // Translate common database errors into clean client errors
  if (error.name === "SequelizeUniqueConstraintError") {
    statusCode = 409;
    const field = error.errors?.[0]?.path;
    message = field ? `A record with this ${field} already exists.` : "Duplicate value.";
  } else if (error.name === "SequelizeForeignKeyConstraintError") {
    statusCode = 400;
    message = "This record is linked to other records (for example attendance or results) and cannot be changed or deleted.";
  }

  // the details of an unexpected failure stay in the server log
  if (statusCode >= 500 && process.env.NODE_ENV !== "development") message = "Something went wrong. Please try again.";

  const response = {
    success: false,
    message
     };

  if (process.env.NODE_ENV === "development") {
    response.stack = error.stack;
    }

  res.status(statusCode).json(response);
};