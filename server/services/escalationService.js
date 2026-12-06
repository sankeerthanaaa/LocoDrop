import Order from '../models/Order.js';
import AgentProfile from '../models/AgentProfile.js';
import User from '../models/User.js';
import { ESCALATION_CONFIG } from '../config/escalation.js';
import { createNotification } from './notificationService.js';
import { sanitizeOrder } from '../utils/orderSerializer.js';

let escalationTimer = null;
let isCycleRunning = false;

const calculateDistanceKm = (p1, p2) => {
  if (
    !p1 ||
    !p2 ||
    !Number.isFinite(Number(p1.lat)) ||
    !Number.isFinite(Number(p1.lng)) ||
    !Number.isFinite(Number(p2.lat)) ||
    !Number.isFinite(Number(p2.lng))
  ) {
    return null;
  }

  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(Number(p2.lat) - Number(p1.lat));
  const dLng = toRad(Number(p2.lng) - Number(p1.lng));
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(Number(p1.lat))) *
      Math.cos(toRad(Number(p2.lat))) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const notifyAdmins = async (io, { message, orderId }) => {
  const admins = await User.find({ role: 'admin' }).select('_id');
  await Promise.all(
    admins.map((admin) =>
      createNotification(io, {
        recipient: admin._id,
        message,
        orderId,
      })
    )
  );
};

export const findEligibleAgentsForOrder = async (order) => {
  const busyAgentIds = await Order.distinct('agent', {
    status: { $in: ['accepted', 'picked_up'] },
    agent: { $ne: null },
  });

  const onlineProfiles = await AgentProfile.find({
    isOnline: true,
    vehicleType: { $in: ['bike', 'cycle', 'walk'] },
    user: { $nin: busyAgentIds },
  }).select('user currentLocation vehicleType');

  return onlineProfiles.filter((profile) => {
    const loc = profile.currentLocation;
    if (!loc || !Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) {
      // Agent is online and free without GPS ping yet; keep eligible like nearby feed
      return true;
    }

    const distKm = calculateDistanceKm(order.pickupCoords, loc);
    if (distKm === null) return true;
    return distKm <= ESCALATION_CONFIG.agentRadiusKm;
  });
};

const processEscalationStage = async (io, order, stageConfig) => {
  const { stage, increasePct, delayMs } = stageConfig;
  const now = new Date();
  const elapsedMs = now.getTime() - new Date(order.createdAt).getTime();
  if (elapsedMs < delayMs) return false;

  const previousFee = order.price;
  const updatedFee = Math.round(previousFee * (1 + increasePct / 100));
  const eligibleAgents = await findEligibleAgentsForOrder(order);
  const eligibleAgentsCount = eligibleAgents.length;
  const rebroadcastSuccess = Boolean(io && eligibleAgentsCount > 0);

  const stageTimestampField =
    stage === 1 ? 'escalation.stage1CompletedAt' : 'escalation.stage2CompletedAt';

  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: 'posted',
      agent: null,
      'escalation.stage': stage - 1,
    },
    {
      $set: {
        price: updatedFee,
        'escalation.stage': stage,
        'escalation.lastEscalatedAt': now,
        [stageTimestampField]: now,
      },
      $push: {
        statusHistory: {
          status: 'posted',
          actor: null,
          eventType: 'order_escalated',
          note:
            eligibleAgentsCount > 0
              ? `Escalation Stage ${stage}: delivery fee increased from ₹${previousFee} to ₹${updatedFee} (+${increasePct}%) and rebroadcast to ${eligibleAgentsCount} eligible agent(s).`
              : `Escalation Stage ${stage}: delivery fee increased from ₹${previousFee} to ₹${updatedFee} (+${increasePct}%), but no eligible online agents were available.`,
          meta: {
            stage,
            previousFee,
            updatedFee,
            increasePct,
            eligibleAgentsCount,
            rebroadcastSuccess,
            escalatedAt: now,
          },
          timestamp: now,
        },
      },
    },
    { new: true }
  ).populate('sender', 'name email phone');

  if (!updatedOrder) {
    // Order was already accepted, cancelled, or escalated concurrently
    return false;
  }

  const serialized = sanitizeOrder(updatedOrder);
  const shortId = updatedOrder._id.toString().slice(-6).toUpperCase();
  const senderId = (updatedOrder.sender._id || updatedOrder.sender).toString();

  if (io) {
    // Targeted rebroadcast only to eligible available online agents (no duplicates)
    eligibleAgents.forEach((profile) => {
      io.to(`user:${profile.user.toString()}`).emit('order:rebroadcast', {
        order: serialized,
        stage,
        previousFee,
        updatedFee,
      });
    });

    const pricePayload = {
      orderId: updatedOrder._id,
      price: updatedFee,
      previousFee,
      stage,
      escalation: serialized.escalation,
      statusHistory: serialized.statusHistory,
    };

    io.to('agents').emit('order:price_updated', pricePayload);
    io.to('admin').emit('order:price_updated', pricePayload);
    io.to(`order:${updatedOrder._id}`).emit('order:price_updated', pricePayload);
    io.to(`user:${senderId}`).emit('order:price_updated', pricePayload);

    const escalationPayload = {
      orderId: updatedOrder._id,
      stage,
      previousFee,
      updatedFee,
      eligibleAgentsCount,
      rebroadcastSuccess,
      escalatedAt: now,
      escalation: serialized.escalation,
      statusHistory: serialized.statusHistory,
    };

    io.to(`order:${updatedOrder._id}`).emit('order:escalated', escalationPayload);
    io.to(`user:${senderId}`).emit('order:escalated', escalationPayload);
    io.to('admin').emit('order:escalated', escalationPayload);
  }

  await createNotification(io, {
    recipient: updatedOrder.sender._id || updatedOrder.sender,
    message:
      eligibleAgentsCount > 0
        ? `Order #${shortId} escalated (Stage ${stage}): delivery fee boosted to ₹${updatedFee} and rebroadcast to ${eligibleAgentsCount} nearby agent(s).`
        : `Order #${shortId} escalated (Stage ${stage}): delivery fee boosted to ₹${updatedFee}. Searching for available agents.`,
    orderId: updatedOrder._id,
  });

  await notifyAdmins(io, {
    message: `Order #${shortId} reached Escalation Stage ${stage} (₹${previousFee} → ₹${updatedFee}, ${eligibleAgentsCount} eligible agent(s)).`,
    orderId: updatedOrder._id,
  });

  return true;
};

const processAutoCancellation = async (io, order) => {
  const now = new Date();
  const elapsedMs = now.getTime() - new Date(order.createdAt).getTime();
  if (elapsedMs < ESCALATION_CONFIG.cancelDelayMs) return false;

  const reason = ESCALATION_CONFIG.autoCancelReason;

  const cancelledOrder = await Order.findOneAndUpdate(
    {
      _id: order._id,
      status: 'posted',
      agent: null,
      'escalation.stage': 2,
    },
    {
      $set: {
        status: 'cancelled',
        cancellationReason: reason,
        cancelledAt: now,
        'escalation.stage': 3,
        'escalation.lastEscalatedAt': now,
      },
      $push: {
        statusHistory: {
          status: 'cancelled',
          actor: null,
          eventType: 'order_auto_cancelled',
          note: reason,
          meta: {
            stage: 3,
            cancellationReason: reason,
            cancelledAt: now,
            previousFee: order.price,
            updatedFee: order.price,
          },
          timestamp: now,
        },
      },
    },
    { new: true }
  );

  if (!cancelledOrder) {
    // Order was already accepted or cancelled concurrently
    return false;
  }

  const serialized = sanitizeOrder(cancelledOrder);
  const shortId = cancelledOrder._id.toString().slice(-6).toUpperCase();
  const senderId = cancelledOrder.sender.toString();

  if (io) {
    const cancelPayload = {
      orderId: cancelledOrder._id,
      status: 'cancelled',
      cancellationReason: reason,
      cancelledAt: now,
      escalation: serialized.escalation,
      statusHistory: serialized.statusHistory,
    };

    io.to(`order:${cancelledOrder._id}`).emit('order:cancelled', cancelPayload);
    io.to(`user:${senderId}`).emit('order:cancelled', cancelPayload);
    io.to('agents').emit('order:cancelled', cancelPayload);
    io.to('admin').emit('order:cancelled', cancelPayload);
  }

  await createNotification(io, {
    recipient: cancelledOrder.sender,
    message: `Order #${shortId} was automatically cancelled: ${reason}`,
    orderId: cancelledOrder._id,
  });

  await notifyAdmins(io, {
    message: `Order #${shortId} auto-cancelled after final escalation timeout.`,
    orderId: cancelledOrder._id,
  });

  return true;
};

export const runEscalationCycle = async (io) => {
  if (isCycleRunning) return;
  isCycleRunning = true;

  try {
    const pendingOrders = await Order.find({
      status: 'posted',
      agent: null,
      $or: [
        { 'escalation.stage': { $in: [0, 1, 2] } },
        { 'escalation.stage': { $exists: false } },
      ],
    }).sort({ createdAt: 1 });

    for (const order of pendingOrders) {
      const stage = order.escalation?.stage ?? 0;

      if (stage === 0) {
        await processEscalationStage(io, order, {
          stage: 1,
          increasePct: ESCALATION_CONFIG.stage1IncreasePct,
          delayMs: ESCALATION_CONFIG.stage1DelayMs,
        });
      } else if (stage === 1) {
        await processEscalationStage(io, order, {
          stage: 2,
          increasePct: ESCALATION_CONFIG.stage2IncreasePct,
          delayMs: ESCALATION_CONFIG.stage2DelayMs,
        });
      } else if (stage === 2) {
        await processAutoCancellation(io, order);
      }
    }
  } catch (err) {
    console.error('Ghost Order Escalation Engine error:', err);
  } finally {
    isCycleRunning = false;
  }
};

export const startEscalationEngine = (io) => {
  if (escalationTimer) return escalationTimer;

  // Run an immediate catch-up check after startup so restarts never miss overdue orders
  setImmediate(() => {
    runEscalationCycle(io);
  });

  escalationTimer = setInterval(() => {
    runEscalationCycle(io);
  }, ESCALATION_CONFIG.pollIntervalMs);

  console.log(
    `⏱️ Ghost Order Escalation Engine started (poll: ${ESCALATION_CONFIG.pollIntervalMs}ms, Stage1: ${ESCALATION_CONFIG.stage1DelayMs}ms, Stage2: ${ESCALATION_CONFIG.stage2DelayMs}ms, Cancel: ${ESCALATION_CONFIG.cancelDelayMs}ms)`
  );

  return escalationTimer;
};

export const stopEscalationEngine = () => {
  if (escalationTimer) {
    clearInterval(escalationTimer);
    escalationTimer = null;
  }
};
