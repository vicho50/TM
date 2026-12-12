// Modelo `Friendship` (spec 026, RF-1 a RF-6): una sola relación por par de usuarios, pendiente o
// aceptada. El índice único sobre `pair` hace que dos solicitudes cruzadas a la vez no creen dos.
import { Schema, model } from "mongoose";
import type { Types } from "mongoose";
import { COLLECTIONS } from "./collections.ts";

export interface FriendshipFields {
  pair: string;
  requester: Types.ObjectId;
  recipient: Types.ObjectId;
  status: "pending" | "accepted";
  createdAt: Date;
}

const FriendshipSchema = new Schema<FriendshipFields>(
  {
    pair: { type: String, required: true, unique: true },
    requester: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recipient: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    status: { type: String, enum: ["pending", "accepted"], required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const Friendship = model<FriendshipFields>("Friendship", FriendshipSchema, COLLECTIONS.friendships);
