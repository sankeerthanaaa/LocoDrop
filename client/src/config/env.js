const normalizeApiOrigin = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') {
    if (import.meta.env.PROD) {
      console.warn(
        '[LocoDrop] VITE_API_URL is not configured in production; falling back to http://localhost:5000'
      );
    }
    return 'http://localhost:5000';
  }

  return rawUrl.trim().replace(/\/+$/, '').replace(/\/api$/i, '');
};

export const API_ORIGIN = normalizeApiOrigin(import.meta.env.VITE_API_URL);
export const API_BASE_URL = `${API_ORIGIN}/api`;
