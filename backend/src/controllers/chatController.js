import mongoose from 'mongoose';
import Chat from '../models/Chat.js';
import Booking from '../models/Booking.js';
import { catchAsync } from '../utils/catchAsync.js';
import { AppError } from '../utils/AppError.js';

export const getOrCreateChat = catchAsync(async (req, res) => {
  const { bookingId, participantId } = req.body;
  if (!mongoose.isValidObjectId(bookingId) || !mongoose.isValidObjectId(participantId)) {
    throw new AppError('A valid booking and chat participant are required.', 400);
  }

  // A chat may only be opened between the customer and the assigned provider
  // for that exact booking. Never trust a client-supplied participant ID.
  const booking = await Booking.findById(bookingId).populate({ path: 'provider', select: 'user' });
  if (!booking) throw new AppError('Booking not found.', 404);
  const customerId = String(booking.customer);
  const providerUserId = booking.provider?.user ? String(booking.provider.user) : '';
  if (!providerUserId) throw new AppError('A provider must be assigned before chat can start.', 409);

  const currentUserId = String(req.user._id);
  if (![customerId, providerUserId].includes(currentUserId)) {
    throw new AppError('You are not a participant in this booking.', 403);
  }
  const expectedParticipantId = currentUserId === customerId ? providerUserId : customerId;
  if (String(participantId) !== expectedParticipantId) {
    throw new AppError('Chat participants must be the customer and assigned provider.', 403);
  }

  let chat = await Chat.findOne({
    booking: booking._id,
    participants: { $all: [customerId, providerUserId] },
  });
  if (!chat) {
    chat = await Chat.create({
      booking: booking._id,
      participants: [customerId, providerUserId],
      messages: [],
    });
  }
  await chat.populate('participants', 'name avatar');
  await chat.populate('messages.sender', 'name avatar');
  res.json({ success: true, data: chat });
});

export const sendMessage = catchAsync(async (req, res) => {
  const chat = await Chat.findById(req.params.id);
  if (!chat) throw new AppError('Chat not found', 404);
  if (!chat.participants.some((participant) => String(participant) === String(req.user._id))) {
    throw new AppError('You are not a participant in this chat.', 403);
  }
  const text = String(req.body?.text || '').trim();
  if (!text || text.length > 4000) throw new AppError('Message must be between 1 and 4000 characters.', 400);

  chat.messages.push({ sender: req.user._id, text });
  chat.lastMessageAt = new Date();
  await chat.save();
  await chat.populate('participants', 'name avatar');
  await chat.populate('messages.sender', 'name avatar');

  const io = req.app.get('io');
  io?.to(`chat:${chat._id}`).emit('chat:message', {
    chatId: chat._id,
    message: chat.messages[chat.messages.length - 1],
  });

  res.json({ success: true, data: chat });
});

export const getChats = catchAsync(async (req, res) => {
  const chats = await Chat.find({ participants: req.user._id })
    .populate('participants', 'name avatar')
    .populate('messages.sender', 'name avatar')
    .sort('-lastMessageAt');
  res.json({ success: true, data: chats });
});
