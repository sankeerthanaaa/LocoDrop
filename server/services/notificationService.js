import Notification from '../models/Notification.js';

const resolveIo = (reqOrIo) => {
  if (!reqOrIo) return null;
  if (typeof reqOrIo.app?.get === 'function') return reqOrIo.app.get('io');
  if (typeof reqOrIo.to === 'function') return reqOrIo;
  return null;
};

export const createNotification = async (reqOrIo, { recipient, message, type = 'order', orderId = null }) => {
  const notification = await Notification.create({
    recipient,
    message,
    type,
    orderId,
  });

  const io = resolveIo(reqOrIo);
  if (io) {
    io.to(`user:${recipient.toString()}`).emit('notification:new', notification);
  }

  return notification;
};
