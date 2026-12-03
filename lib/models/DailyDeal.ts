import mongoose, { Schema, Document, Model } from 'mongoose';
import { DEAL_DISCOUNT_TYPES, DEAL_MODES, type DealDiscountType, type DealMode } from '@/lib/deals-shared';

export interface IDailyDeal extends Document {
  title: string;
  badgeLabel: string;
  productId: string;
  productHandle: string;
  discountType: DealDiscountType;
  discountValue: number;
  mode: DealMode;
  startsAt: Date;
  endsAt: Date;
  maxClaims: number;
  claimedQty: number;
  claimedDateKey: string;
  showInAnnouncement: boolean;
  allowPromoStacking: boolean;
  sortOrder: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DailyDealSchema = new Schema<IDailyDeal>(
  {
    title: { type: String, default: 'Deal of the Day', trim: true },
    badgeLabel: { type: String, default: 'Deal of the Day', trim: true },
    productId: { type: String, required: true, trim: true, index: true },
    productHandle: { type: String, required: true, lowercase: true, trim: true },
    discountType: { type: String, enum: DEAL_DISCOUNT_TYPES, required: true },
    discountValue: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: DEAL_MODES, default: 'scheduled' },
    startsAt: { type: Date, required: true },
    endsAt: { type: Date, required: true },
    maxClaims: { type: Number, default: 0, min: 0 },
    claimedQty: { type: Number, default: 0, min: 0 },
    claimedDateKey: { type: String, default: '' },
    showInAnnouncement: { type: Boolean, default: true },
    allowPromoStacking: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
  },
  { timestamps: true }
);

DailyDealSchema.index({ active: 1, mode: 1, sortOrder: 1, startsAt: -1 });

export const DailyDeal: Model<IDailyDeal> =
  mongoose.models.DailyDeal || mongoose.model<IDailyDeal>('DailyDeal', DailyDealSchema);
