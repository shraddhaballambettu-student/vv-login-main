import { Router, type Request, type Response } from "express";
import mongoose from "mongoose";
import User from "../models/User";
import { OpportunityNotification } from "../models/Ecosystem";
import { getSessionUserId } from "../auth/session";

const router = Router();

function requireUserId(req: Request, res: Response): string | null {
  const userId = getSessionUserId(req);
  if (!userId) {
    res.status(401).json({ message: "Your session has expired. Please login again." });
    return null;
  }
  return userId;
}

router.get("/opportunity-notifications", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;
  const notifications = await OpportunityNotification.find({ user: userId, inAppVisible: true })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate("opportunity", "title organization type officialNotificationUrl applicationDeadline eligibilitySummary status");
  res.json({ message: "Opportunity notifications loaded.", notifications });
});

router.patch("/opportunity-notifications/preferences", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;
  const updates: { opportunityInAppNotifications?: boolean; opportunityEmailNotifications?: boolean } = {};
  if (typeof req.body.inApp === "boolean") updates.opportunityInAppNotifications = req.body.inApp;
  if (typeof req.body.email === "boolean") updates.opportunityEmailNotifications = req.body.email;
  if (!Object.keys(updates).length) {
    res.status(400).json({ message: "Choose an in-app or email notification preference." });
    return;
  }
  const user = await User.findByIdAndUpdate(userId, { $set: updates }, { new: true }).select(
    "opportunityInAppNotifications opportunityEmailNotifications"
  );
  if (!user) {
    res.status(401).json({ message: "Your account could not be verified." });
    return;
  }
  res.json({
    message: "Notification preferences saved.",
    preferences: {
      inApp: user.opportunityInAppNotifications ?? true,
      email: user.opportunityEmailNotifications ?? false,
    },
  });
});

router.patch("/opportunity-notifications/:id/read", async (req, res) => {
  const userId = requireUserId(req, res);
  if (!userId) return;
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ message: "Invalid notification identifier." });
    return;
  }
  const notification = await OpportunityNotification.findOneAndUpdate(
    { _id: req.params.id, user: userId, inAppVisible: true },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!notification) {
    res.status(404).json({ message: "Notification not found." });
    return;
  }
  res.json({ message: "Notification marked as read." });
});

export default router;
