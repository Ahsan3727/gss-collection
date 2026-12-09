import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IOwnerDevice extends Document {
  tokenHash: string;
  adminEmail: string;
  adminName: string;
  deviceName: string;
  fcmToken?: string;
  alertsEnabled: boolean;
  lastSeenAt: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const OwnerDeviceSchema = new Schema<IOwnerDevice>(
  {
    tokenHash: { type: String, required: true, unique: true, index: true },
    adminEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    adminName: { type: String, default: 'Admin' },
    deviceName: { type: String, default: 'Android Device', maxlength: 120 },
    fcmToken: { type: String, default: '', index: true },
    alertsEnabled: { type: Boolean, default: true },
    lastSeenAt: { type: Date, default: Date.now },
    expiresAt: {
      type: Date,
      required: true,
      index: { expires: 0 },
    },
  },
  { timestamps: true }
);

export const OwnerDevice: Model<IOwnerDevice> =
  mongoose.models.OwnerDevice || mongoose.model<IOwnerDevice>('OwnerDevice', OwnerDeviceSchema);
