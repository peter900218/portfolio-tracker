function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  res.status(status).json({
    error: {
      status,
      message: err.message || 'Internal Server Error',
      ...(err.details && { details: err.details }),
    },
  });
}

function notFound(req, res) {
  res.status(404).json({
    error: {
      status: 404,
      message: `Route ${req.method} ${req.path} not found`,
    },
  });
}

module.exports = { errorHandler, notFound };
