import mongoose from 'mongoose';
import { SPORTS, SPORT_CODES } from '../../../shared/sports.js';

const { Schema, model } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, required: true, ...extra });

export { SPORTS, SPORT_CODES };
export const VISIBILITY = ['everyone', 'followers', 'only_me'];

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    displayName: { type: String, required: true, trim: true, maxlength: 60 },
    homeArea: { type: String, default: '', maxlength: 60 },
    bio: { type: String, default: '', maxlength: 200 },
    weeklyGoalMinutes: { type: Number, default: 150, min: 10, max: 3000 },
  },
  { timestamps: true },
);

const activitySchema = new Schema(
  {
    userId: ref('User'),
    sport: { type: String, enum: SPORT_CODES, required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 2000 },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, required: true },
    distanceM: { type: Number, default: 0, min: 0 },
    movingTimeS: { type: Number, required: true, min: 0 },
    elevationGainM: { type: Number, default: 0, min: 0 },
    // Stored so that pace can be sorted with an index. Activities without distance sort last.
    paceSPerKm: { type: Number, default: 99999 },
    avgHeartRate: Number,
    isCommute: { type: Boolean, default: false },
    isIndoor: { type: Boolean, default: false },
    visibility: { type: String, enum: VISIBILITY, default: 'followers' },
    route: { type: [[Number]], default: [] }, // simplified [lat, lng] pairs
    photos: { type: [Schema.Types.ObjectId], default: [] },
    kudosCount: { type: Number, default: 0 },
    commentCount: { type: Number, default: 0 },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
activitySchema.index({ userId: 1, deletedAt: 1, startedAt: -1 });
activitySchema.index({ userId: 1, deletedAt: 1, distanceM: -1 });
activitySchema.index({ userId: 1, deletedAt: 1, paceSPerKm: 1 });

const streamSchema = new Schema({
  activityId: ref('Activity', { unique: true }),
  timeS: [Number],
  distanceM: [Number],
  altitudeM: [Number],
  heartRate: [Number],
  latlng: { type: [[Number]], default: [] },
});

// Photos are kept in MongoDB, so hosts with temporary disks lose nothing. The browser shrinks them first.
const photoSchema = new Schema({ activityId: ref('Activity', { index: true }), userId: ref('User', { index: true }), type: String, data: Buffer }, { timestamps: true });

const followSchema = new Schema({ followerId: ref('User'), followeeId: ref('User') }, { timestamps: true });
followSchema.index({ followerId: 1, followeeId: 1 }, { unique: true });

const kudosSchema = new Schema({ activityId: ref('Activity'), userId: ref('User') }, { timestamps: true });
kudosSchema.index({ activityId: 1, userId: 1 }, { unique: true });

const commentSchema = new Schema(
  { activityId: ref('Activity', { index: true }), userId: ref('User'), body: { type: String, required: true, maxlength: 2000 } },
  { timestamps: true },
);

const savedViewSchema = new Schema(
  {
    userId: ref('User'),
    name: { type: String, required: true, trim: true, maxlength: 40 },
    query: { type: String, default: '' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);
savedViewSchema.index({ userId: 1, name: 1 }, { unique: true });

const feedPreferenceSchema = new Schema(
  {
    userId: ref('User', { unique: true }),
    sort: { type: String, enum: ['latest', 'personalised'], default: 'latest' },
    hiddenSports: { type: [String], default: [] },
    hideCommutes: { type: Boolean, default: false },
    hideIndoor: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// Emails and IP addresses are stored only as keyed hashes. MongoDB removes rows after 30 days.
const authAttemptSchema = new Schema({
  reference: { type: String, required: true, unique: true },
  action: String,
  outcome: String,
  emailHash: String,
  ipHash: String,
  createdAt: { type: Date, default: Date.now, expires: 30 * 24 * 3600 },
});

const authCodeSchema = new Schema({
  emailHash: { type: String, required: true, index: true },
  codeHash: { type: String, required: true },
  tries: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 },
});

const refreshTokenSchema = new Schema({
  userId: ref('User'),
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

const uploadSchema = new Schema(
  {
    userId: ref('User'),
    fileName: String,
    fileSha256: { type: String, required: true },
    status: { type: String, enum: ['queued', 'processing', 'ready', 'failed'], default: 'queued' },
    error: String,
    activityId: { type: Schema.Types.ObjectId, ref: 'Activity' },
  },
  { timestamps: true },
);
uploadSchema.index({ userId: 1, fileSha256: 1 });

const companionProfileSchema = new Schema(
  {
    userId: ref('User', { unique: true }),
    goal: { type: String, enum: ['stay_active', 'endurance', 'speed', 'strength'], default: 'stay_active' },
    diet: { type: String, enum: ['any', 'vegetarian', 'vegan', 'jain', 'eggetarian'], default: 'any' },
    allergies: { type: [String], default: [] },
    dislikes: { type: [String], default: [] },
    area: { type: String, default: '', maxlength: 60 },
    healthConsent: { type: Boolean, default: false },
    foodConsent: { type: Boolean, default: false },
    isAdult: { type: Boolean, default: false },
    isDiscoverable: { type: Boolean, default: false },
  },
  { timestamps: true },
);

const companionMessageSchema = new Schema({
  userId: ref('User', { index: true }),
  role: { type: String, enum: ['user', 'assistant'], required: true },
  text: { type: String, required: true },
  cards: { type: Schema.Types.Mixed, default: null },
  createdAt: { type: Date, default: Date.now, expires: 90 * 24 * 3600 },
});

const reminderSchema = new Schema(
  {
    userId: ref('User', { index: true }),
    text: { type: String, required: true, maxlength: 140 },
    time: { type: String, required: true }, // "06:30" in the athlete's own time zone
    days: { type: [Number], required: true }, // 0 = Sunday
    timeZone: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    lastSentOn: { type: String, default: '' }, // local date, so each reminder fires once a day
  },
  { timestamps: true },
);

const mealSchema = new Schema({
  name: { type: String, required: true, unique: true },
  mealTime: { type: String, enum: ['breakfast', 'lunch', 'dinner', 'snack'], required: true },
  why: String,
  diets: [String],
  allergens: [String],
  ingredients: [String],
  goals: [String],
});

const hiddenAthleteSchema = new Schema({ userId: ref('User'), hiddenUserId: ref('User'), isBlocked: { type: Boolean, default: false } });
hiddenAthleteSchema.index({ userId: 1, hiddenUserId: 1 }, { unique: true });

export const User = model('User', userSchema);
export const Activity = model('Activity', activitySchema);
export const Stream = model('Stream', streamSchema);
export const Photo = model('Photo', photoSchema);
export const Follow = model('Follow', followSchema);
export const Kudos = model('Kudos', kudosSchema);
export const Comment = model('Comment', commentSchema);
export const SavedView = model('SavedView', savedViewSchema);
export const FeedPreference = model('FeedPreference', feedPreferenceSchema);
export const AuthAttempt = model('AuthAttempt', authAttemptSchema);
export const AuthCode = model('AuthCode', authCodeSchema);
export const RefreshToken = model('RefreshToken', refreshTokenSchema);
export const Upload = model('Upload', uploadSchema);
export const CompanionProfile = model('CompanionProfile', companionProfileSchema);
export const CompanionMessage = model('CompanionMessage', companionMessageSchema);
export const Reminder = model('Reminder', reminderSchema);
export const Meal = model('Meal', mealSchema);
export const HiddenAthlete = model('HiddenAthlete', hiddenAthleteSchema);
