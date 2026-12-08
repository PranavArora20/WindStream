const PRODUCTION_ORIGINS = ["https://windstream.sbs", "https://windstreamm.netlify.app"];
const DEFAULT_DEV_ORIGINS = "http://localhost:3000,http://localhost:3001";

const normalizeOrigin = (value) => {
  try {
    const url = new URL(value);
    const isWebOrigin =
      (url.protocol === "https:" || url.protocol === "http:") &&
      url.href === `${url.origin}/`;

    return isWebOrigin ? url.origin : null;
  } catch {
    return null;
  }
};

// Reads the environment when called: dotenv loads after this module is imported.
const allowedOrigins = () => {
  if (process.env.NODE_ENV !== "development") {
    return PRODUCTION_ORIGINS;
  }

  const devOrigins = (process.env.DEV_ORIGINS || DEFAULT_DEV_ORIGINS)
    .split(",")
    .map((value) => normalizeOrigin(value.trim()))
    .filter(Boolean);

  return [...PRODUCTION_ORIGINS, ...devOrigins];
};

const requireTrustedOrigin = (req, res, next) => {
  const origin = normalizeOrigin(req.get("origin"));

  if (!origin || !allowedOrigins().includes(origin)) {
    return res
      .status(403)
      .json({ status: false, message: "Request origin is not allowed" });
  }

  next();
};

export { allowedOrigins, requireTrustedOrigin };
