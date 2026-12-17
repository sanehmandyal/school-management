import { Router } from 'express';
import { Announcement, Notification, StudentLeaveRequest } from '../models/index.js';
import { requirePermission } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { announcementSchema, notificationSchema, studentLeaveReviewSchema } from '../validatorsPhase5.js';
import { audit } from '../utils/http.js';
import { loadTenantDoc } from '../utils/tenant.js';

export const communicationRouter = Router();

communicationRouter.get('/announcements', requirePermission('school:notifications:read'), async (req, res) => {
  const items = await Announcement.find({ schoolId: { $in: [req.schoolId, null] } })
    .populate({ path: 'publishedBy', select: 'name role', match: { schoolId: req.schoolId } })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ items });
});

communicationRouter.post('/announcements', requirePermission('school:notifications:write'), validate(announcementSchema), async (req, res) => {
  const announcement = await Announcement.create({
    ...req.input,
    schoolId: req.schoolId,
    publishedBy: req.user._id,
  });
  await audit(req, 'communication.announcement_published', { schoolId: req.schoolId, targetType: 'Announcement', targetId: announcement._id });
  res.status(201).json({ announcement });
});

communicationRouter.get('/notifications', requirePermission('school:notifications:read'), async (req, res) => {
  const items = await Notification.find({
    schoolId: req.schoolId,
    $or: [{ userId: req.user._id }, { userId: null, targetRole: req.user.role }, { userId: null, targetRole: null }],
  }).sort({ createdAt: -1 }).limit(50).lean();
  res.json({ items });
});

communicationRouter.post('/notifications', requirePermission('school:notifications:write'), validate(notificationSchema), async (req, res) => {
  // Extensible channel architecture: in_app is stored immediately; email/sms/whatsapp are queued for provider dispatch.
  const status = req.input.channel === 'in_app' ? 'sent' : 'queued';
  const notification = await Notification.create({
    ...req.input,
    schoolId: req.schoolId,
    status,
  });
  await audit(req, 'communication.notification_sent', {
    schoolId: req.schoolId,
    targetType: 'Notification',
    targetId: notification._id,
    meta: { channel: notification.channel, type: notification.type },
  });
  res.status(201).json({ notification });
});

communicationRouter.get('/student-leaves', requirePermission('school:students:read'), async (req, res) => {
  const items = await StudentLeaveRequest.find({ schoolId: req.schoolId })
    .populate({ path: 'studentId', select: 'fullName studentCode', match: { schoolId: req.schoolId } })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json({ items });
});

communicationRouter.patch('/student-leaves/:id', requirePermission('school:students:write'), validate(studentLeaveReviewSchema), async (req, res) => {
  const leave = await loadTenantDoc(StudentLeaveRequest, req.params.id, req.schoolId, 'Student leave request');
  leave.status = req.input.status;
  leave.reviewedBy = req.user._id;
  await leave.save();
  res.json({ leave });
});
