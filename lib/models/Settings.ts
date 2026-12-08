import mongoose, { Schema, Document, Model } from 'mongoose';

export interface ISettings extends Document {
  storeName: string;
  tagline: string;
  baseCurrency: string;
  freeShippingFrom: number;
  shipping: {
    pk: { id: string; label: string; eta: string; price: number }[];
    intl: { id: string; label: string; eta: string; price: number }[];
  };
  announcements: string[];
  contact: {
    email: string;
    phone: string;
    hours: string;
    address: string;
  };
  social?: {
    tiktok: string;
    instagram: string;
    facebook: string;
  };
  bank: {
    bankName: string;
    accountTitle: string;
    accountNumber: string;
  };
  hero?: {
    eyebrow: string;
    headline: string;
    description: string;
    imageUrl: string;
    imageAlt?: string;
    linkHref?: string;
    price?: number;
  };
  ringSizes?: {
    ladies: { size: string; note?: string }[];
    gents: { size: string; note?: string }[];
    fitTip: string;
  };
  spotlightId?: string;
  moderateReviews: boolean;
}

const RingSizeRowSchema = new Schema(
  {
    size: { type: String, required: true, trim: true },
    note: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const SettingsSchema = new Schema<ISettings>(
  {
    storeName: { type: String, default: 'GSS Collection' },
    tagline: { type: String, default: 'Silver rings, set with stone' },
    baseCurrency: { type: String, default: 'PKR' },
    freeShippingFrom: { type: Number, default: 0 },
    shipping: {
      pk: {
        type: [
          {
            id: String,
            label: String,
            eta: String,
            price: Number,
          },
        ],
        default: [
          { id: 'std', label: 'Standard delivery', eta: '3 to 5 business days', price: 0 },
          { id: 'exp', label: 'Express delivery', eta: '1 to 2 business days', price: 0 },
        ],
      },
      intl: {
        type: [
          {
            id: String,
            label: String,
            eta: String,
            price: Number,
          },
        ],
        default: [
          { id: 'std', label: 'International standard', eta: '7 to 14 business days', price: 0 },
          { id: 'exp', label: 'International express', eta: '3 to 5 business days', price: 0 },
        ],
      },
    },
    announcements: {
      type: [String],
      default: [
        'Use code WELCOME10 for 10% off your first order',
        'Free delivery on every order — nationwide & worldwide',
        'Cash on delivery available across Pakistan',
      ],
    },
    contact: {
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      hours: { type: String, default: 'Mon to Sat, 10:00 to 18:00 (PKT)' },
      address: { type: String, default: '' },
    },
    social: {
      tiktok: { type: String, default: 'https://vt.tiktok.com/ZSsUUhYPp/' },
      instagram: { type: String, default: '' },
      facebook: { type: String, default: '' },
    },
    bank: {
      bankName: { type: String, default: 'Meezan Bank' },
      accountTitle: { type: String, default: 'GSS Collection' },
      accountNumber: { type: String, default: '' },
    },
    hero: {
      eyebrow: { type: String, default: 'Handcrafted in 925 Sterling Silver' },
      headline: { type: String, default: 'Natural untreated gemstones, set for a lifetime.' },
      description: {
        type: String,
        default:
          'Individually crafted with hallmarked silver and earth-mined stones. From bold signets to delicate solitaires.',
      },
      imageUrl: { type: String, default: '' },
      imageAlt: { type: String, default: '' },
      linkHref: { type: String, default: '/collections/all' },
      price: { type: Number, default: 0 },
    },
    ringSizes: {
      ladies: {
        type: [RingSizeRowSchema],
        default: [
          { size: '5', note: '' },
          { size: '6', note: '' },
          { size: '7', note: '' },
          { size: '8', note: '' },
          { size: '9', note: '' },
        ],
      },
      gents: {
        type: [RingSizeRowSchema],
        default: [
          { size: '7', note: '' },
          { size: '8', note: '' },
          { size: '9', note: '' },
          { size: '10', note: '' },
          { size: '11', note: '' },
          { size: '12', note: '' },
        ],
      },
      fitTip: {
        type: String,
        default: 'If you fall between sizes, we recommend selecting the larger size for wider bands.',
      },
    },
    spotlightId: { type: String, default: 'p01' },
    moderateReviews: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Settings: Model<ISettings> =
  mongoose.models.Settings || mongoose.model<ISettings>('Settings', SettingsSchema);
