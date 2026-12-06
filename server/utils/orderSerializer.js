export const buildOtpStatus = (deliveryOtp = {}) => {
  const now = Date.now();
  const maxAttempts = deliveryOtp?.maxAttempts || 5;
  const attempts = deliveryOtp?.attempts || 0;
  const expiresAt = deliveryOtp?.expiresAt ? new Date(deliveryOtp.expiresAt) : null;
  const lockedUntil = deliveryOtp?.lockedUntil ? new Date(deliveryOtp.lockedUntil) : null;
  const generatedAt = deliveryOtp?.generatedAt ? new Date(deliveryOtp.generatedAt) : null;
  const verifiedAt = deliveryOtp?.verifiedAt ? new Date(deliveryOtp.verifiedAt) : null;
  const used = Boolean(deliveryOtp?.used);

  const isExpired = Boolean(expiresAt && now > expiresAt.getTime());
  const isLocked = Boolean(lockedUntil && now < lockedUntil.getTime());
  const hasActiveOtp = Boolean(generatedAt && expiresAt && !used && !isExpired);

  return {
    hasActiveOtp,
    generatedAt,
    expiresAt,
    isExpired,
    attempts,
    maxAttempts,
    remainingAttempts: Math.max(0, maxAttempts - attempts),
    isLocked,
    lockedUntil,
    verifiedAt,
    used,
  };
};

export const sanitizeOrder = (orderDoc) => {
  if (!orderDoc) return null;
  const obj = typeof orderDoc.toObject === 'function' ? orderDoc.toObject() : { ...orderDoc };
  const otpStatus = buildOtpStatus(obj.deliveryOtp);

  if (obj.deliveryOtp) {
    delete obj.deliveryOtp.hash;
    delete obj.deliveryOtp.demoCode;
    delete obj.deliveryOtp;
  }

  return {
    ...obj,
    otpStatus,
  };
};

export const sanitizeOrders = (orders = []) => orders.map(sanitizeOrder);
