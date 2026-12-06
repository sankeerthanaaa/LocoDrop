const parsePositiveNumber = (rawValue, fallback) => {
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

export const ESCALATION_CONFIG = {
  pollIntervalMs: parsePositiveNumber(process.env.ESCALATION_POLL_INTERVAL_MS, 15000),
  stage1DelayMs: parsePositiveNumber(process.env.ESCALATION_STAGE1_DELAY_MS, 2 * 60 * 1000),
  stage1IncreasePct: parsePositiveNumber(process.env.ESCALATION_STAGE1_INCREASE_PCT, 10),
  stage2DelayMs: parsePositiveNumber(process.env.ESCALATION_STAGE2_DELAY_MS, 4 * 60 * 1000),
  stage2IncreasePct: parsePositiveNumber(process.env.ESCALATION_STAGE2_INCREASE_PCT, 15),
  cancelDelayMs: parsePositiveNumber(process.env.ESCALATION_CANCEL_DELAY_MS, 6 * 60 * 1000),
  agentRadiusKm: parsePositiveNumber(process.env.ESCALATION_AGENT_RADIUS_KM, 15),
  autoCancelReason: 'No agent accepted the order within the configured timeout.',
};
