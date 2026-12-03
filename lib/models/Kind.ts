import mongoose, { Schema, Document, Model } from 'mongoose';
import { KIND_SIZE_MODES, type KindSizeMode } from '@/lib/kinds-shared';

export interface IKind extends Document {
  slug: string;
  name: string;
  sizeMode: KindSizeMode;
  fixedSize: string;
  sizes: string[];
  cardLabel: string;
  detailLabel: string;
  detailNote: string;
  sortOrder: number;
  active: boolean;
  system: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const KindSchema = new Schema<IKind>(
  {
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    sizeMode: { type: String, enum: KIND_SIZE_MODES, default: 'fixed' },
    fixedSize: { type: String, default: '', lowercase: true, trim: true },
    sizes: [{ type: String, lowercase: true, trim: true }],
    cardLabel: { type: String, default: '', trim: true },
    detailLabel: { type: String, default: '', trim: true },
    detailNote: { type: String, default: '', trim: true },
    sortOrder: { type: Number, default: 0 },
    active: { type: Boolean, default: true, index: true },
    system: { type: Boolean, default: false },
  },
  { timestamps: true }
);

KindSchema.index({ active: 1, sortOrder: 1, createdAt: 1 });

export const Kind: Model<IKind> =
  mongoose.models.Kind || mongoose.model<IKind>('Kind', KindSchema);
